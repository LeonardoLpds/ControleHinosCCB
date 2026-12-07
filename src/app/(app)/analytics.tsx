import { Text } from '@/components/ui/typography';
import { Card, Page, uiStyles } from '@/components/ui-kit';

export default function AnalyticsScreen() {
  return <Page>
    <Card title="Analítica (Em breve)">
      <Text style={uiStyles.body} className="text-text">Ranking de hinos, repertório ocioso e filtros por período serão disponibilizados em uma versão futura.</Text>
    </Card>
  </Page>;
}
