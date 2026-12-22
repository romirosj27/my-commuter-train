import { View } from 'react-native';
import { INTERESTS } from '@/core/rules';
import type { Interest } from '@/core/types';
import { Option } from './kit';

export function Interests({ value, onChange }: { value: Interest[]; onChange: (next: Interest[]) => void }) {
  return (
    <View>
      {(Object.keys(INTERESTS) as Interest[]).map((i) => (
        <Option key={i} multi label={INTERESTS[i]} selected={value.includes(i)} onPress={() => onChange(value.includes(i) ? value.filter((x) => x !== i) : [...value, i])} />
      ))}
    </View>
  );
}
