from django.contrib.auth.models import User
from django.db import connection
from django.test import TestCase
from rest_framework.test import APIClient

from apps.core.models import Company, CompanyOption, Employee, InventoryItem, OrderPart, StockMovement, Visit


class StockWriteOffTests(TestCase):
    url = '/api/stock/write-off-visit/'

    def setUp(self):
        self.owner = User.objects.create_user(username='stock-owner')
        self.company = Company.objects.create(owner=self.owner, name='Stock test', business_type='sto')
        self.visit = Visit.objects.create(
            company=self.company, plate='QA-STOCK', client='Тест', phone='0000000000',
            status='ORDERED', payment_status='unpaid',
        )
        self.item = InventoryItem.objects.create(
            company=self.company, brand='Test', article='PAD', name='Pads',
            quantity=3, buy_price=950, sell_price=1400,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.owner)
        response = self.client.post('/api/order-parts/', {
            'visit': self.visit.id, 'name': 'Pads', 'brand': 'Test', 'article': 'PAD',
            'quantity': '1', 'buy_price': '950', 'sell_price': '1400',
            'supplier': 'Мій склад', 'supplier_color': 'supplier-local',
            'status': 'ARRIVED',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.part = OrderPart.objects.get(pk=response.data['id'])
        self.payload = {'visit_id': self.visit.id, 'order_part_id': self.part.id, 'reserved_quantity': 1}
        self.assertEqual(response.data['reserved_quantity'], 1)

    def inventory_state(self):
        with connection.cursor() as cursor:
            cursor.execute('SELECT quantity, reserved_quantity FROM core_inventoryitem WHERE id=%s', [self.item.id])
            return cursor.fetchone()

    def ready(self):
        # Exercise the public status endpoint; neither payment nor Done changes stock.
        response = self.client.patch(
            f'/api/visits/{self.visit.id}/', {'status': 'DONE'}, format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)

    def post(self, **changes):
        return self.client.post(self.url, {**self.payload, **changes}, format='json')

    def test_confirmed_line_is_deducted_once_without_mutating_visit(self):
        self.assertEqual(self.inventory_state(), (3, 1))
        self.assertEqual(self.post().status_code, 409)
        self.ready()
        self.assertEqual(self.inventory_state(), (3, 1))
        response = self.post()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data, {'ok': True, 'written': 1, 'quantity': 1})
        self.assertEqual(self.inventory_state(), (2, 0))
        self.visit.refresh_from_db()
        self.assertEqual((self.visit.status, self.visit.payment_status), ('DONE', 'unpaid'))
        self.assertEqual(self.post().data, {'ok': True, 'written': 0, 'already_written': True})
        self.assertEqual(self.inventory_state(), (2, 0))
        movement = StockMovement.objects.get(source_order_part=self.part, movement_type='write_off')
        self.assertEqual(movement.quantity, -1)
        self.assertEqual(movement.created_by_id, self.owner.id)
        response = self.client.get(f'/api/visits/{self.visit.id}/')
        self.assertEqual(response.data['parts'][0]['stock_status'], 'sold')
        self.assertEqual(response.data['parts'][0]['reserved_quantity'], 0)

    def test_never_deducts_a_stale_or_legacy_unknown_quantity(self):
        self.ready()
        self.assertEqual(self.post(reserved_quantity=2).status_code, 409)
        with connection.cursor() as cursor:
            cursor.execute('UPDATE core_orderpart SET reserved_quantity=0 WHERE id=%s', [self.part.id])
        self.assertEqual(self.post().status_code, 409)
        self.assertEqual(self.inventory_state(), (3, 1))
        self.assertFalse(StockMovement.objects.filter(source_order_part=self.part, movement_type='write_off').exists())

    def test_write_off_respects_company_and_inventory_permissions(self):
        self.ready()
        mechanic = User.objects.create_user(username='stock-mechanic')
        Employee.objects.create(user=mechanic, company=self.company, role='mechanic', can_manage_inventory=False)
        self.client.force_authenticate(user=mechanic)
        self.assertEqual(self.post().status_code, 403)

        other = User.objects.create_user(username='stock-other-owner')
        Company.objects.create(owner=other, name='Other company', business_type='sto')
        self.client.force_authenticate(user=other)
        self.assertEqual(self.post().status_code, 404)
        self.assertEqual(self.inventory_state(), (3, 1))

    def test_preserves_other_line_reserved_from_same_stock(self):
        another = self.client.post('/api/order-parts/', {
            'visit': self.visit.id, 'name': 'Other pads', 'brand': 'Test', 'article': 'PAD',
            'quantity': '1', 'buy_price': '950', 'sell_price': '1400',
            'supplier': 'Мій склад', 'status': 'ARRIVED',
        }, format='json')
        self.assertEqual(another.status_code, 201, another.data)
        self.ready()
        self.assertEqual(self.inventory_state(), (3, 2))
        self.assertEqual(self.post().status_code, 200)
        self.assertEqual(self.inventory_state(), (2, 1))
        self.assertFalse(StockMovement.objects.filter(
            source_order_part_id=another.data['id'], movement_type='write_off',
        ).exists())

    def test_existing_return_flow_restocks_the_deducted_part(self):
        self.ready()
        self.assertEqual(self.post().status_code, 200)
        returned = self.client.post(f'/api/order-parts/{self.part.id}/return/', {
            'quantity': 1, 'reason': 'Тестове повернення', 'return_to_stock': True,
        }, format='json')
        self.assertEqual(returned.status_code, 200, returned.data)
        self.assertEqual(self.inventory_state(), (3, 0))
        self.assertEqual(returned.data['part']['stock_status'], 'returned')
        self.assertEqual(self.post().status_code, 409)
        self.assertEqual(self.inventory_state(), (3, 0))

    def test_refused_part_is_not_deducted_even_on_finished_visit(self):
        self.ready()
        OrderPart.objects.filter(id=self.part.id).update(status='UNAVAILABLE')
        self.assertEqual(self.post().status_code, 409)
        self.assertEqual(self.inventory_state(), (3, 1))

    def test_custom_ready_status_from_own_company_allows_write_off(self):
        option = CompanyOption.objects.create(
            company=self.company, key='QA_CUSTOM_READY', label='Тест: готово',
            group=CompanyOption.GROUP_STO_VISIT_STATUS, mode=CompanyOption.MODE_STO,
            semantic_role='ready',
        )
        Visit.objects.filter(id=self.visit.id).update(status=option.key)
        self.assertEqual(self.post().status_code, 200)
        self.assertEqual(self.inventory_state(), (2, 0))
