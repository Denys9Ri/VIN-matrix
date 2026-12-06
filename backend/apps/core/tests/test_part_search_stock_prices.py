from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.core.models import Company, InventoryItem, Supplier


@override_settings(SECRET_KEY='test-part-search-stock-prices', DEBUG=False, ALLOWED_HOSTS=['testserver'])
class PartSearchStockPricesTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username='parts-search-qa')
        self.company = Company.objects.create(owner=self.owner, name='Parts QA')
        self.client = APIClient()
        self.client.force_authenticate(user=self.owner)

    def test_local_search_includes_stock_sale_price_only_for_own_company(self):
        other_owner = User.objects.create_user(username='parts-search-other-qa')
        other = Company.objects.create(owner=other_owner, name='Other QA')
        for company, price in [(self.company, 1400), (other, 2300)]:
            InventoryItem.objects.create(
                company=company, brand='QA', article='QA-PAD-STOCK-0612',
                name='Test pads', quantity=3, buy_price=950, sell_price=price,
            )

        result = self.client.get('/api/search-parts/', {'q': 'QA-PAD-STOCK-0612'})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(len(result.data), 1)
        self.assertTrue(result.data[0]['is_local'])
        self.assertEqual(result.data[0]['sell_price'], 1400.0)
        self.assertEqual(result.data[0]['buy_price'], 950.0)

    @patch('apps.core.views.requests.post')
    def test_disabled_api_supplier_is_not_queried(self, request_post):
        Supplier.objects.create(
            company=self.company, name='Omega', api_type='omega',
            api_key='test-placeholder', is_active=False,
        )
        result = self.client.get('/api/search-parts/', {'q': 'QA-PAD-STOCK-0612'})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.data, [])
        request_post.assert_not_called()
