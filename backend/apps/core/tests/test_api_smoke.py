from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.core.models import Category, Company, CompanyOption, Employee, InventoryItem, OrderPart, ServiceCatalog, Supplier, VehicleRecommendation, Visit
from apps.core.onboarding_views import get_onboarding_row, initialize_onboarding


@override_settings(SECRET_KEY='test-secret-key', DEBUG=False, ALLOWED_HOSTS=['testserver'])
class ApiSmokeTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='owner', password='pass12345')
        self.company = Company.objects.create(owner=self.user, name='Test STO')
        self.client = APIClient()

    def authenticate(self):
        response = self.client.post('/token/', {'username': 'owner', 'password': 'pass12345'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['access']}")

    def test_auth_token_pair(self):
        response = self.client.post('/token/', {'username': 'owner', 'password': 'pass12345'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)

    def test_visits_list_requires_auth_then_returns_company_visits(self):
        Visit.objects.create(company=self.company, plate='AA1234BB', client='Client', phone='+380501112233')
        self.assertEqual(self.client.get('/api/visits/').status_code, 401)
        self.authenticate()
        response = self.client.get('/api/visits/?history=true')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)

    def test_payments_list_is_available_for_authenticated_user(self):
        Visit.objects.create(company=self.company, plate='AA1234BB', client='Client', phone='+380501112233')
        self.authenticate()
        response = self.client.get('/api/payments/')
        self.assertEqual(response.status_code, 200)

    def test_inventory_list_returns_company_items(self):
        category = Category.objects.create(company=self.company, name='Filters')
        supplier = Supplier.objects.create(company=self.company, name='Supplier')
        InventoryItem.objects.create(company=self.company, category=category, supplier=supplier, brand='MANN', article='W712/95', name='Oil filter', quantity=3, buy_price=100, sell_price=150)
        self.authenticate()
        response = self.client.get('/api/inventory/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)

    def test_public_landing_lead_is_accepted(self):
        response = self.client.post(
            '/api/landing/leads/',
            {'name': 'Ірина', 'phone': '+380501112233', 'type': 'СТО', 'team': '4–10'},
            format='json',
        )
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data['ok'])

    def test_manual_visit_service_is_added_to_sto_price_list_once(self):
        visit = Visit.objects.create(company=self.company, plate='AA1234BB', client='Client', phone='+380501112233')
        self.authenticate()

        first = self.client.post('/api/order-services/', {
            'visit': visit.id,
            'name': 'Заміна передніх колодок',
            'price': '800.00',
            'quantity': 1,
        }, format='json')
        self.assertEqual(first.status_code, 201, first.data)

        catalog = ServiceCatalog.objects.get(company=self.company, name='Заміна передніх колодок')
        self.assertEqual(str(catalog.price), '800.00')

        second = self.client.post('/api/order-services/', {
            'visit': visit.id,
            'name': 'заміна передніх колодок',
            'price': '650.00',
            'quantity': 1,
        }, format='json')
        self.assertEqual(second.status_code, 201, second.data)
        self.assertEqual(ServiceCatalog.objects.filter(company=self.company, name__iexact='Заміна передніх колодок').count(), 1)

        catalog.refresh_from_db()
        self.assertEqual(str(catalog.price), '800.00')

    def test_store_order_service_does_not_pollute_sto_price_list(self):
        self.company.business_type = 'store'
        self.company.save(update_fields=['business_type'])
        visit = Visit.objects.create(company=self.company, plate='STORE1', client='Buyer', phone='+380501112233')
        self.authenticate()

        response = self.client.post('/api/order-services/', {
            'visit': visit.id,
            'name': 'Доставка',
            'price': '200.00',
            'quantity': 1,
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        self.assertFalse(ServiceCatalog.objects.filter(company=self.company, name='Доставка').exists())

    def test_attention_diagnostic_item_creates_recommendation_without_duplicates(self):
        visit = Visit.objects.create(
            company=self.company,
            plate='AA5678BB',
            client='Diagnostic Client',
            phone='+380501234567',
            delivery_data='{"mileage":"100000"}',
        )
        self.authenticate()
        payload = {
            'visit': visit.id,
            'status': 'completed',
            'checklist': {
                'brakes': {'status': 'attention', 'note': 'Заміна колодок через 2000 км'},
            },
            'summary': 'Гальмівна система потребує уваги.',
        }
        first = self.client.post('/api/visit-diagnostic-checklist/', payload, format='json')
        self.assertEqual(first.status_code, 200, first.data)
        self.assertEqual(first.data['recommendation_sync']['created'], 1)
        recommendation = VehicleRecommendation.objects.get(visit=visit)
        self.assertEqual(recommendation.due_mileage, 102000)

        payload['checklist'] = first.data['checklist']
        second = self.client.post('/api/visit-diagnostic-checklist/', payload, format='json')
        self.assertEqual(second.status_code, 200, second.data)
        self.assertEqual(VehicleRecommendation.objects.filter(visit=visit).count(), 1)

    def _create_part(self, visit, status, suffix):
        return OrderPart.objects.create(
            visit=visit,
            brand='TEST',
            article=f'PART-{suffix}',
            name=f'Part {suffix}',
            buy_price='100.00',
            sell_price='150.00',
            quantity=1,
            supplier='Supplier',
            status=status,
        )

    def test_finishing_visit_auto_receives_only_unfinished_parts(self):
        visit = Visit.objects.create(
            company=self.company,
            plate='AA9000BB',
            client='Parts Client',
            phone='+380501119999',
            status='IN_PROGRESS',
        )
        auto_statuses = [
            'WAITING', 'ORDERED', 'PENDING', 'DRAFT', 'SELECTION',
            'PROCESSING', 'IN_PROCESS', 'IN_TRANSIT', 'ROAD', 'DELIVERY',
        ]
        protected_statuses = ['ARRIVED', 'RECEIVED', 'INSTALLED', 'UNAVAILABLE', 'RETURNED', 'CANCELLED']
        parts = {}
        for idx, status in enumerate(auto_statuses + protected_statuses):
            parts[status] = self._create_part(visit, status, idx)

        self.authenticate()
        response = self.client.patch(f'/api/visits/{visit.id}/', {'status': 'DONE'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)

        for status in auto_statuses:
            parts[status].refresh_from_db()
            self.assertEqual(parts[status].status, 'ARRIVED', status)
        for status in protected_statuses:
            parts[status].refresh_from_db()
            self.assertEqual(parts[status].status, status)

    def test_already_finished_visit_does_not_overwrite_later_manual_part_status(self):
        visit = Visit.objects.create(
            company=self.company,
            plate='AA9001BB',
            client='Manual Status Client',
            phone='+380501118888',
            status='IN_PROGRESS',
        )
        part = self._create_part(visit, 'WAITING', 'manual')
        self.authenticate()

        response = self.client.patch(f'/api/visits/{visit.id}/', {'status': 'DONE'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        part.refresh_from_db()
        self.assertEqual(part.status, 'ARRIVED')

        # A user may still deliberately control the part afterwards. A later
        # unrelated save of an already-final visit must not force ARRIVED again.
        OrderPart.objects.filter(pk=part.pk).update(status='IN_TRANSIT')
        response = self.client.patch(f'/api/visits/{visit.id}/', {'comment': 'Контрольна примітка'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        part.refresh_from_db()
        self.assertEqual(part.status, 'IN_TRANSIT')

    def test_non_final_visit_status_change_keeps_part_logistics_untouched(self):
        visit = Visit.objects.create(
            company=self.company,
            plate='AA9002BB',
            client='Active Visit Client',
            phone='+380501117777',
            status='SELECTION',
        )
        part = self._create_part(visit, 'WAITING', 'active')
        self.authenticate()

        response = self.client.patch(f'/api/visits/{visit.id}/', {'status': 'IN_PROGRESS'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        part.refresh_from_db()
        self.assertEqual(part.status, 'WAITING')


@override_settings(SECRET_KEY='test-onboarding-secret-key', DEBUG=False, ALLOWED_HOSTS=['testserver'])
class OnboardingDeferTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username='onboarding-owner')
        self.company = Company.objects.create(
            owner=self.owner, name='Existing Company', phone='+380501234567', business_type='store',
        )
        initialize_onboarding(self.company)
        self.client = APIClient()
        self.client.force_authenticate(user=self.owner)

    def defer(self):
        return self.client.post('/api/onboarding/', {'action': 'defer_setup'}, format='json')

    def test_skip_persists_without_changing_mode_and_settings_remain_available(self):
        self.assertTrue(self.client.get('/api/onboarding/').data['onboarding_required'])
        result = self.defer()
        self.assertEqual(result.status_code, 200, result.data)
        self.assertFalse(result.data['onboarding_required'])
        self.assertTrue(result.data['state']['setup_deferred'])
        self.assertTrue(result.data['show_checklist'])
        self.assertFalse(result.data['state']['business_type_selected'])
        self.assertTrue(CompanyOption.objects.filter(company=self.company, group='store_order_status').exists())

        fresh = self.client.get('/api/onboarding/')
        self.assertFalse(fresh.data['onboarding_required'])
        self.assertIn('no-store', fresh['Cache-Control'])
        self.company.refresh_from_db()
        self.assertEqual(self.company.business_type, 'store')
        self.assertEqual(self.company.name, 'Existing Company')
        self.assertEqual(self.company.phone, '+380501234567')
        self.assertEqual(self.defer().status_code, 200)

        original_completion = get_onboarding_row(self.company)['completed_at']
        edited = self.client.patch(
            '/api/onboarding/', {'action': 'documents', 'document_signature': 'Service Owner'}, format='json',
        )
        self.assertEqual(edited.status_code, 200, edited.data)
        self.assertFalse(edited.data['onboarding_required'])
        self.assertEqual(edited.data['company']['document_signature'], 'Service Owner')
        self.assertEqual(get_onboarding_row(self.company)['completed_at'], original_completion)

    def test_skip_does_not_bypass_required_registration_details_or_owner_permissions(self):
        mechanic = User.objects.create_user(username='onboarding-mechanic')
        Employee.objects.create(user=mechanic, company=self.company, role='mechanic')
        self.client.force_authenticate(user=mechanic)
        self.assertEqual(self.defer().status_code, 403)
        self.client.force_authenticate(user=self.owner)
        self.company.phone = ''
        self.company.save(update_fields=['phone'])
        incomplete = self.defer()
        self.assertEqual(incomplete.status_code, 400, incomplete.data)
        self.assertFalse(get_onboarding_row(self.company)['is_completed'])

    def test_guided_completion_still_requires_explicit_business_type(self):
        pending = self.client.post('/api/onboarding/', {'action': 'complete'}, format='json')
        self.assertEqual(pending.status_code, 400, pending.data)
        chosen = self.client.patch('/api/onboarding/', {'action': 'business', 'business_type': 'sto'}, format='json')
        self.assertEqual(chosen.status_code, 200, chosen.data)
        done = self.client.post('/api/onboarding/', {'action': 'complete'}, format='json')
        self.assertEqual(done.status_code, 200, done.data)
        self.assertFalse(done.data['onboarding_required'])
        self.assertFalse(done.data['state'].get('setup_deferred', False))
