from datetime import datetime, time, timedelta

from django.contrib.auth.models import User
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.core.models import (
    Company, Employee, InventoryItem, OrderPart, OrderService, Supplier, SupplierAccount, Visit, WorkPost,
)


@override_settings(SECRET_KEY='visit-list-test-secret', DEBUG=False, ALLOWED_HOSTS=['testserver'])
class VisitListQueriesTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = User.objects.create_user(username='visit-list-owner')
        cls.company = Company.objects.create(owner=cls.owner, name='List test STO', business_type='sto')
        cls.mechanic = User.objects.create_user(username='visit-list-mechanic', first_name='Test Mechanic')
        Employee.objects.create(user=cls.mechanic, company=cls.company, role='mechanic', can_take_payments=True)
        cls.post = WorkPost.objects.create(company=cls.company, name='Post 1')
        cls.supplier = Supplier.objects.create(company=cls.company, name='Test supplier')
        cls.default = SupplierAccount.objects.create(supplier=cls.supplier, name='Default', is_default=True)
        cls.other = SupplierAccount.objects.create(supplier=cls.supplier, name='Another')
        cls.selected = SupplierAccount.objects.create(supplier=cls.supplier, name='Historical', is_active=False)
        SupplierAccount.objects.create(supplier=cls.supplier, name='Unselected inactive', is_active=False)
        cls.inventory = InventoryItem.objects.create(
            company=cls.company, name='Stock test', brand='Stock', article='Part 1', quantity=5, buy_price=5, sell_price=25,
        )
        cls.board_day = timezone.localdate() - timedelta(days=2)

    def make_visit(self, number, *, payments=True, with_relations=True):
        visit = Visit.objects.create(
            company=self.company, status='PENDING', plate=f'TEST{number:04}', client='Test', phone='0000000000',
            work_post=self.post, responsible_mechanic=self.mechanic, prepayment_amount='19.00',
            scheduled_datetime=timezone.make_aware(datetime.combine(self.board_day, time(12))),
        )
        if with_relations:
            part = OrderPart.objects.create(
                visit=visit, name='Part test', brand='Test', article='01', buy_price='100.00', sell_price='180.00',
                quantity='1.50', supplier='Test', supplier_ref=self.supplier, supplier_account=self.selected,
            )
            OrderService.objects.create(
                visit=visit, name='Service test', price='125.00', quantity=2, mechanic=self.mechanic,
                commission_amount='30.00', commission_percent='12.00',
            )
            with connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE core_orderpart SET stock_status='reserved', reserved_quantity=2, inventory_item_id=%s WHERE id=%s",
                    [self.inventory.pk, part.pk],
                )
        if payments:
            with connection.cursor() as cursor:
                for amount, comment in [('30.00', 'first'), ('37.50', 'second')]:
                    cursor.execute(
                        'INSERT INTO core_visitpayment (company_id, visit_id, amount, payment_type, payment_purpose, comment, created_at) '
                        'VALUES (%s, %s, %s, %s, %s, %s, %s)',
                        [self.company.pk, visit.pk, amount, 'cash', 'partial', comment, timezone.now()],
                    )
        return visit

    def request_list(self, url):
        client = APIClient()
        client.force_authenticate(user=User.objects.get(pk=self.owner.pk))
        with CaptureQueriesContext(connection) as captured:
            response = client.get(url)
        self.assertEqual(response.status_code, 200, response.data)
        return len(captured), response.data

    def test_query_count_does_not_grow_per_visit(self):
        self.make_visit(1)
        for url in (f'/api/visits/?date={self.board_day}', '/api/visits/?history=true', '/api/visits/?search=TEST'):
            with self.subTest(url=url):
                first_count, first = self.request_list(url)
                visits = [self.make_visit(n) for n in range(2, 9)]
                many_count, many = self.request_list(url)
                Visit.objects.filter(pk__in=[visit.pk for visit in visits]).delete()
                self.assertEqual(len(first), 1)
                self.assertEqual(len(many), 8)
                self.assertLessEqual(many_count, first_count + 1, (first_count, many_count))
                self.assertLessEqual(many_count, 15)

    def test_list_payload_matches_non_batched_detail_for_owner_and_payment_operator(self):
        paid_visit = self.make_visit(1)
        empty_visit = self.make_visit(2, payments=False, with_relations=False)
        outsider = User.objects.create_user(username='visit-list-outsider')
        other_company = Company.objects.create(owner=outsider, name='Another STO', business_type='sto')
        other_visit = Visit.objects.create(company=other_company, plate='TEST0001', client='Outside')
        for user in (self.owner, self.mechanic):
            with self.subTest(user=user.username):
                client = APIClient()
                client.force_authenticate(user=user)
                response = client.get('/api/visits/?history=true')
                self.assertEqual(response.status_code, 200)
                rows = {row['id']: row for row in response.json()}
                self.assertNotIn(other_visit.pk, rows)
                for visit in (paid_visit, empty_visit):
                    detail = client.get(f'/api/visits/{visit.pk}/')
                    self.assertEqual(detail.status_code, 200)
                    self.assertEqual(rows[visit.pk], detail.json())

                paid = rows[paid_visit.pk]
                self.assertEqual(paid['paid_amount'], 67.5)
                self.assertEqual(paid['grand_total'], 520.0)
                self.assertEqual(paid['debt_amount'], 452.5)
                self.assertEqual([payment['comment'] for payment in paid['payments']], ['second', 'first'])
                self.assertEqual(paid['parts'][0]['inventory_item_label'], 'Stock Part 1')
                self.assertEqual(paid['parts'][0]['reserved_quantity'], 2)
                options = paid['parts'][0]['supplier_account_options']
                self.assertEqual([account['id'] for account in options], [self.default.pk, self.other.pk, self.selected.pk])
                self.assertFalse(options[-1]['is_active'])
                self.assertEqual(rows[empty_visit.pk]['paid_amount'], 19.0)
                self.assertEqual(rows[empty_visit.pk]['payments'], [])
                if user == self.mechanic:
                    self.assertNotIn('profit', paid['finance'])
                    self.assertNotIn('buy_price', paid['parts'][0])
                    self.assertNotIn('commission_amount', paid['services'][0])
