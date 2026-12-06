from django.db import connection, transaction
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .access_control import CanManageInventory
from .models import CompanyOption, InventoryItem, OrderPart, StockMovement, Visit
from .safe_crm_views import safe_ensure_company
from .stock_reservations import RESERVED, SOLD
from .visit_part_status_sync import FINAL_VISIT_STATUSES


def qty_value(value):
    try:
        return max(int(float(str(value or 1).replace(',', '.'))), 1)
    except Exception:
        return 1


def extra(table, columns, item_id, defaults):
    try:
        with connection.cursor() as cursor:
            cursor.execute(f"SELECT {', '.join(columns)} FROM {table} WHERE id=%s", [item_id])
            row = cursor.fetchone()
        return row or defaults
    except Exception:
        return defaults


def log_move(request, item, move_type, quantity, note='', part=None):
    return StockMovement.objects.create(
        company=item.company,
        inventory_item=item,
        movement_type=move_type,
        supplier=item.supplier,
        source_order_part=part,
        brand=item.brand,
        article=item.article,
        name=item.name,
        quantity=quantity,
        buy_price=item.buy_price,
        sell_price=item.sell_price,
        note=note,
        created_by=request.user,
    )


class StockMinQuantityView(APIView):
    permission_classes = [IsAuthenticated, CanManageInventory]

    def post(self, request):
        company = safe_ensure_company(request.user)
        item = InventoryItem.objects.filter(company=company, id=request.data.get('item_id')).first() if company else None
        if not item:
            return Response({'error': 'Товар не знайдено'}, status=404)
        minimum = max(qty_value(request.data.get('min_quantity')) if request.data.get('min_quantity') else 0, 0)
        with connection.cursor() as cursor:
            cursor.execute('UPDATE core_inventoryitem SET min_quantity=%s WHERE id=%s', [minimum, item.id])
        return Response({'ok': True, 'min_quantity': minimum})


class StockReserveView(APIView):
    permission_classes = [IsAuthenticated, CanManageInventory]

    @transaction.atomic
    def post(self, request):
        company = safe_ensure_company(request.user)
        part = OrderPart.objects.filter(id=request.data.get('order_part_id'), visit__company=company).first() if company else None
        if not part:
            return Response({'error': 'Запчастину у візиті не знайдено'}, status=404)
        item_id = request.data.get('inventory_item_id')
        items = InventoryItem.objects.select_for_update().filter(company=company)
        item = items.filter(id=item_id).first() if item_id else items.filter(brand__iexact=part.brand, article__iexact=part.article).first()
        if not item:
            return Response({'error': 'Товар на складі не знайдено'}, status=404)
        part = OrderPart.objects.select_for_update().filter(id=part.id, visit__company=company).first()
        if not part:
            return Response({'error': 'Запчастину у візиті не знайдено'}, status=404)
        old_status, old_item_id, old_quantity = extra(
            'core_orderpart', ['stock_status', 'inventory_item_id', 'reserved_quantity'], part.id, ('none', None, 0),
        )
        if old_status == RESERVED:
            if old_item_id == item.id and old_quantity:
                return Response({'ok': True, 'already_reserved': True})
            return Response({'error': 'У цієї запчастини вже є резерв. Спочатку перевірте його.'}, status=409)
        if old_status in (SOLD, 'written_off'):
            return Response({'error': 'Цю запчастину вже списано.'}, status=409)
        quantity = qty_value(part.quantity)
        reserved, _minimum = extra('core_inventoryitem', ['reserved_quantity', 'min_quantity'], item.id, (0, 0))
        available = int(item.quantity or 0) - int(reserved or 0)
        if available < quantity:
            return Response({'error': f'Недостатньо на складі. Доступно: {available}'}, status=400)
        with connection.cursor() as cursor:
            cursor.execute('UPDATE core_inventoryitem SET reserved_quantity=COALESCE(reserved_quantity,0)+%s WHERE id=%s', [quantity, item.id])
            cursor.execute("UPDATE core_orderpart SET inventory_item_id=%s, stock_status='reserved', reserved_quantity=%s, status='ARRIVED' WHERE id=%s", [item.id, quantity, part.id])
        log_move(request, item, 'reserve', quantity, f'Резерв під візит №{part.visit_id}', part)
        return Response({'ok': True})


class StockReleaseView(APIView):
    permission_classes = [IsAuthenticated, CanManageInventory]

    @transaction.atomic
    def post(self, request):
        company = safe_ensure_company(request.user)
        part = OrderPart.objects.filter(id=request.data.get('order_part_id'), visit__company=company).first() if company else None
        if not part:
            return Response({'error': 'Запчастину не знайдено'}, status=404)
        stock_status, item_id = extra('core_orderpart', ['stock_status', 'inventory_item_id'], part.id, ('none', None))
        item = InventoryItem.objects.filter(company=company, id=item_id).first() if item_id else None
        if not item or stock_status != 'reserved':
            return Response({'error': 'Ця запчастина не в резерві'}, status=400)
        quantity = qty_value(part.quantity)
        with connection.cursor() as cursor:
            cursor.execute('UPDATE core_inventoryitem SET reserved_quantity=GREATEST(COALESCE(reserved_quantity,0)-%s,0) WHERE id=%s', [quantity, item.id])
            cursor.execute("UPDATE core_orderpart SET stock_status='none', inventory_item_id=NULL, reserved_quantity=0 WHERE id=%s", [part.id])
        log_move(request, item, 'release', quantity, f'Зняття резерву з візиту №{part.visit_id}', part)
        return Response({'ok': True})


NON_CONSUMED_PART_STATUSES = frozenset({'UNAVAILABLE', 'RETURNED', 'DEFECTIVE', 'CANCELLED'})


def visit_ready_for_stock_write_off(visit):
    if visit.status in FINAL_VISIT_STATUSES:
        return True
    if visit.company.business_type == CompanyOption.MODE_STORE:
        group, roles = CompanyOption.GROUP_STORE_ORDER_STATUS, ('done',)
    else:
        group, roles = CompanyOption.GROUP_STO_VISIT_STATUS, ('ready', 'done')
    return CompanyOption.objects.filter(
        company_id=visit.company_id, group=group, key=visit.status,
        is_active=True, semantic_role__in=roles,
    ).exists()


class StockWriteOffInput(serializers.Serializer):
    visit_id = serializers.IntegerField(min_value=1)
    order_part_id = serializers.IntegerField(min_value=1)
    reserved_quantity = serializers.IntegerField(min_value=1)


class StockWriteOffVisitView(APIView):
    permission_classes = [IsAuthenticated, CanManageInventory]

    @transaction.atomic
    def post(self, request):
        payload = StockWriteOffInput(data=request.data)
        payload.is_valid(raise_exception=True)
        values = payload.validated_data
        company = safe_ensure_company(request.user)
        visit = Visit.objects.select_for_update().filter(
            company=company, id=values['visit_id'],
        ).first() if company else None
        if not visit:
            return Response({'error': 'Візит не знайдено'}, status=404)
        parts = OrderPart.objects.filter(visit=visit, id=values['order_part_id'])
        part = parts.first()
        if not part:
            return Response({'error': 'Запчастину у візиті не знайдено'}, status=404)

        def reservation():
            return extra(
                'core_orderpart', ['stock_status', 'inventory_item_id', 'reserved_quantity'],
                part.id, ('none', None, 0),
            )

        stock_status, item_id, _ = reservation()
        if stock_status in (SOLD, 'written_off'):
            return Response({'ok': True, 'written': 0, 'already_written': True})
        if not visit_ready_for_stock_write_off(visit):
            return Response({'error': 'Спочатку встановіть для візиту статус «Готово».'}, status=409)
        if stock_status != RESERVED or not item_id:
            return Response({'error': 'Ця запчастина не в резерві.'}, status=409)
        # The existing inventory flows lock the stock item before mutating its
        # linked part. Follow the same order and recheck after acquiring both.
        item = InventoryItem.objects.select_for_update().filter(company=company, id=item_id).first()
        part = parts.select_for_update().first() if item else None
        if not part:
            return Response({'error': 'Товар або запчастину не знайдено.'}, status=409)

        stock_status, actual_item_id, stored_quantity = reservation()
        if stock_status in (SOLD, 'written_off'):
            return Response({'ok': True, 'written': 0, 'already_written': True})
        if part.status in NON_CONSUMED_PART_STATUSES:
            return Response({'error': 'Відмовлену або повернену запчастину не можна списати як використану.'}, status=409)
        if stock_status != RESERVED or actual_item_id != item_id:
            return Response({'error': 'Резерв змінився. Оновіть візит і перевірте запчастину.'}, status=409)

        # The global reserve also includes other visits. Do not guess how
        # many units belong to a legacy line that did not record its quantity.
        quantity = int(stored_quantity or 0)
        if quantity <= 0:
            return Response({'error': 'Кількість цього резерву не підтверджена. Спочатку звірте склад.'}, status=409)
        if quantity != values['reserved_quantity']:
            return Response({'error': 'Кількість у резерві змінилася. Підтвердьте списання ще раз.'}, status=409)

        with connection.cursor() as cursor:
            cursor.execute(
                """
                UPDATE core_inventoryitem
                SET quantity = quantity - %s, reserved_quantity = reserved_quantity - %s, updated_at = CURRENT_TIMESTAMP
                WHERE id = %s AND company_id = %s
                  AND quantity >= %s AND reserved_quantity >= %s
                """,
                [quantity, quantity, item.id, company.id, quantity, quantity],
            )
            if cursor.rowcount != 1:
                return Response({'error': 'На складі недостатньо товару або резерв не збігається. Перевірте залишки.'}, status=409)
            cursor.execute(
                "UPDATE core_orderpart SET stock_status=%s, reserved_quantity=0 WHERE id=%s",
                [SOLD, part.id],
            )

        log_move(request, item, 'write_off', -quantity, f'Списано для візиту №{visit.id}', part)
        return Response({'ok': True, 'written': 1, 'quantity': quantity})
