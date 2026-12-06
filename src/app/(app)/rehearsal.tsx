import { Text } from 'react-native';
import { Card, Page, uiStyles } from '@/components/ui-kit';

export default function RehearsalScreen() {
  return <Page>
    <Card title="Ensaio Mensal">
      <Text style={uiStyles.body}>As pendências de ensaio estarão disponíveis aqui em breve.</Text>
    </Card>
  </Page>;
}
