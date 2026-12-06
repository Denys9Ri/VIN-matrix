from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.core.models import Company, Employee, InventoryItem, Supplier, Visit


class GlobalSearchTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username='qa-search-owner')
        self.company = Company.objects.create(owner=self.owner, name='QA workshop')
        other_owner = User.objects.create_user(username='qa-other-owner')
        other_company = Company.objects.create(owner=other_owner, name='Other workshop')
        self.visit = Visit.objects.create(
            company=self.company, plate='QA0612TEST', client='Own Test Client',
            phone='+380000000063', status='COMPLETED',
        )
        self.other = Visit.objects.create(
            company=other_company, plate=self.visit.plate, client='Other Test Client',
            phone='+380000000064', status='COMPLETED',
        )
        self.supplier = Supplier.objects.create(company=self.company, name='QA0612TEST supplier')
        InventoryItem.objects.create(
            company=self.company, brand='QA', article=self.visit.plate, name='QA stock item',
            quantity=3, buy_price='950', sell_price='1400', supplier=self.supplier,
        )
        self.client = APIClient()
        self.url = reverse('global-search')

    def test_endpoint_requires_authentication(self):
        self.assertIn(self.client.get(self.url, {'q': self.visit.plate}).status_code, (401, 403))

    def test_finds_completed_visit_by_plate_and_bare_or_prefixed_id(self):
        self.client.force_authenticate(self.owner)
        for query in (self.visit.plate.lower(), str(self.visit.pk), f'№ {self.visit.pk}', f'#{self.visit.pk}'):
            with self.subTest(query=query):
                response = self.client.get(self.url, {'q': query, 'limit': 'invalid'})
                self.assertEqual(response.status_code, 200, response.data)
                visits = [item for item in response.data['results'] if item['kind'] == 'visit']
                self.assertEqual([item['data']['visit_id'] for item in visits], [self.visit.pk])
                self.assertTrue(visits[0]['url'].startswith(f'/visits?visit_id={self.visit.pk}&date='))

    def test_exact_id_is_first_even_with_stock_article_match(self):
        self.client.force_authenticate(self.owner)
        InventoryItem.objects.create(
            company=self.company, brand='QA', article=str(self.visit.pk), name='Matching article',
            quantity=3, buy_price='950', sell_price='1400',
        )
        response = self.client.get(self.url, {'q': str(self.visit.pk), 'limit': 1})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['results'][0]['kind'], 'visit')

    def test_other_company_id_does_not_expose_record(self):
        self.client.force_authenticate(self.owner)
        response = self.client.get(self.url, {'q': str(self.other.pk)})
        self.assertEqual(response.status_code, 200, response.data)
        visit_ids = [item['data']['visit_id'] for item in response.data['results'] if item['kind'] == 'visit']
        self.assertNotIn(self.other.pk, visit_ids)
        self.assertNotIn('Other Test Client', str(response.data))

    def test_mechanic_sees_operational_visit_but_not_restricted_sections(self):
        mechanic = User.objects.create_user(username='qa-restricted-mechanic')
        Employee.objects.create(
            company=self.company, user=mechanic, role='mechanic', can_view_clients=False,
            can_manage_inventory=False, can_view_finances=False, can_take_payments=False,
        )
        self.client.force_authenticate(mechanic)
        response = self.client.get(self.url, {'q': self.visit.plate})
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn('visit', response.data['groups'])
        result = next(item for item in response.data['results'] if item['kind'] == 'visit')
        operational_visit = self.client.get(f'/api/visits/{self.visit.pk}/').data
        for field in ('client', 'phone'):
            self.assertEqual(result['data'][field], operational_visit[field])
        for group in ('client', 'inventory', 'supplier'):
            self.assertNotIn(group, response.data['groups'])
        self.assertNotIn('1400', str(response.data))
