"""Read-side loading for the visit list and its legacy SQL-backed fields."""

from collections import defaultdict

from django.db import connection
from django.db.models import Prefetch

from .models import InventoryItem, OrderPart, OrderService, Supplier, SupplierAccount


def with_visit_list_relations(queryset):
    accounts = SupplierAccount.objects.only(
        'id', 'supplier_id', 'name', 'is_default', 'is_active',
    ).order_by('-is_default', 'name', 'id')
    suppliers = Supplier.objects.only('id').prefetch_related(
        Prefetch('accounts', queryset=accounts, to_attr='_visit_list_accounts'),
    )
    parts = OrderPart.objects.prefetch_related(Prefetch('supplier_ref', queryset=suppliers))
    services = OrderService.objects.select_related('mechanic')
    return queryset.select_related('work_post', 'responsible_mechanic').prefetch_related(
        Prefetch('parts', queryset=parts),
        Prefetch('services', queryset=services),
    )


def _chunks(ids):
    # Fit both SQLite and PostgreSQL parameter limits even on long histories.
    for offset in range(0, len(ids), 500):
        yield ids[offset:offset + 500]


def _rows_for_ids(sql, ids):
    with connection.cursor() as cursor:
        for chunk in _chunks(ids):
            cursor.execute(sql.format(','.join(['%s'] * len(chunk))), chunk)
            yield from cursor.fetchall()


def load_legacy_visit_fields(visits):
    """Populate data on this list's instances, not on reusable/global caches."""
    visit_ids = [visit.pk for visit in visits]
    parts = {part.pk: part for visit in visits for part in visit.parts.all()}
    payment_rows = defaultdict(list)
    payment_totals = {}
    for row in _rows_for_ids(
        'SELECT visit_id, id, amount, payment_type, payment_purpose, comment, created_at '
        'FROM core_visitpayment WHERE visit_id IN ({}) ORDER BY visit_id, created_at DESC, id DESC',
        visit_ids,
    ):
        visit_id, pk, amount, kind, purpose, comment, created_at = row
        payment_rows[visit_id].append({
            'id': pk, 'amount': float(amount or 0), 'payment_type': kind,
            'payment_purpose': purpose, 'comment': comment or '', 'created_at': created_at,
        })
    for visit_id, paid in _rows_for_ids(
        'SELECT visit_id, COALESCE(SUM(amount), 0) FROM core_visitpayment '
        'WHERE visit_id IN ({}) GROUP BY visit_id',
        visit_ids,
    ):
        payment_totals[visit_id] = float(paid or 0)
    for visit in visits:
        visit._visit_list_payment_rows = payment_rows[visit.pk]
        visit._visit_list_paid = payment_totals.get(visit.pk, 0)

    stock = {
        pk: (status, inventory, quantity)
        for pk, status, inventory, quantity in _rows_for_ids(
            'SELECT id, stock_status, inventory_item_id, reserved_quantity FROM core_orderpart '
            'WHERE id IN ({})',
            list(parts),
        )
    }
    inventory_ids = {inventory for _, inventory, _ in stock.values() if inventory}
    inventory = InventoryItem.objects.only('id', 'brand', 'article').in_bulk(inventory_ids)
    for pk, part in parts.items():
        part._serialized_stock_extra = stock.get(pk, ('none', None, 0))
        item = inventory.get(part._serialized_stock_extra[1])
        part._visit_list_inventory_label = f'{item.brand} {item.article}' if item else None
