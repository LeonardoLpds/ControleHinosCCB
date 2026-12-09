import { Text } from '@/components/ui/typography';

export function HomeTitle() {
  return (
    <Text
      accessibilityRole="header"
      className="text-center text-[12px] uppercase tracking-[4px] text-text"
      style={{ fontFamily: 'Archivo', fontWeight: '600' }}
    >
      HINOS CCB
    </Text>
  );
}
