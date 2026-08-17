import { LayoutGrid, List } from 'lucide-react';

export default function ViewToggle({ value, onChange, className = '' }) {
  return (
    <div className={`view-toggle ${className}`.trim()}>
      <button type="button" className={value === 'grid' ? 'active' : ''} onClick={() => onChange('grid')} title="Grid view">
        <LayoutGrid size={15} />
      </button>
      <button type="button" className={value === 'list' ? 'active' : ''} onClick={() => onChange('list')} title="List view">
        <List size={15} />
      </button>
    </div>
  );
}
