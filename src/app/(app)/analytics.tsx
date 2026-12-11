import { Text } from '@/components/ui/typography';
import { Card, Page } from '@/components/kit';
import { routeHeadingProps } from '@/features/navigation/route-heading';

export default function AnalyticsScreen() {
  return <Page>
    <Card>
      <Text {...routeHeadingProps} accessibilityRole="header" className="text-[17px] font-semibold text-text">Analítica (Em breve)</Text>
      <Text className="text-[15px] leading-[22px] text-text">Ranking de hinos, repertório ocioso e filtros por período serão disponibilizados em uma versão futura.</Text>
    </Card>
  </Page>;
}
