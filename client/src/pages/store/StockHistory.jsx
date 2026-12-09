import { useSearchParams } from 'react-router-dom';
import ResourcePage from '../../components/ui/ResourcePage.jsx';
import { movementColumns } from './movementColumns.jsx';

export default function StockHistory() {
  const [query] = useSearchParams();

  return (
    <ResourcePage
      title="menu.stockHistory"
      subtitle="stock.history.subtitle"
      endpoint="/parts/movements"
      lookups={['parts']}
      defaultParams={{ part_id: query.get('part') || '' }}
      searchPlaceholder="stock.history.search"
      columns={movementColumns}
      filters={[
        { key: 'movement_type', label: 'stock.col.type', options: ['in', 'out'], prefix: 'movement' },
        { key: 'part_id', label: 'stock.col.part', lookup: 'parts' },
        { key: 'from', label: 'common.from', type: 'date' },
        { key: 'to', label: 'common.to', type: 'date' },
      ]}
    />
  );
}