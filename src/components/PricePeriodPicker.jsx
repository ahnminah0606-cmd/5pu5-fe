import './price-period-picker.css';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group.jsx';

// 동일 기간을 다시 눌러도 선택이 비지 않도록 기존 조회 조건을 유지한다.
export default function PricePeriodPicker({ value, onChange, label, className }) {
  return <ToggleGroup className={`price-period-picker ${className || ''}`} aria-label={label} value={[String(value)]}
    variant="outline" spacing={0} onValueChange={values => { if (values.length) onChange(Number(values[0])); }}>
    {[1, 3, 6, 12].map(month => <ToggleGroupItem key={month} value={String(month)}>
      {month === 12 ? '1년' : `${month}개월`}
    </ToggleGroupItem>)}
  </ToggleGroup>;
}
