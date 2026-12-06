from django.db import migrations


def ensure_stock_reservation_columns(apps, schema_editor):
    # Legacy production instances already have these raw-SQL stock columns.
    # Only fill missing columns; never rebuild tables or touch reservations.
    columns_by_table = {
        'core_inventoryitem': {
            'reserved_quantity': 'integer NOT NULL DEFAULT 0',
            'min_quantity': 'integer NOT NULL DEFAULT 0',
        },
        'core_orderpart': {
            'inventory_item_id': 'bigint NULL REFERENCES core_inventoryitem(id) ON DELETE SET NULL',
            'stock_status': "varchar(20) NOT NULL DEFAULT 'none'",
            'reserved_quantity': 'integer NOT NULL DEFAULT 0',
        },
    }
    connection = schema_editor.connection
    with connection.cursor() as cursor:
        for table, columns in columns_by_table.items():
            present = {column.name for column in connection.introspection.get_table_description(cursor, table)}
            for column, definition in columns.items():
                if column not in present:
                    cursor.execute(f'ALTER TABLE {table} ADD COLUMN {column} {definition}')


class Migration(migrations.Migration):
    dependencies = [('core', '0013_acceptance_act_terms')]
    operations = [migrations.RunPython(ensure_stock_reservation_columns, migrations.RunPython.noop)]
