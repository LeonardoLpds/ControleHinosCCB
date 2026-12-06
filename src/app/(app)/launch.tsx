import { useMemo, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { Redirect } from 'expo-router';
import type { Href } from 'expo-router';
import { useSession } from '@/context/session-context';
import { parseSong, positionLabels, positions, serviceLabels, serviceTypes } from '@/lib/domain';
import type { Position, ServiceType } from '@/lib/domain';
import { createPerformanceSubmission } from '@/lib/performance-submission';
import type { PerformanceSubmission } from '@/lib/performance-submission';
import { Button, Card, Field, Notice, Page, PickerRow } from '@/components/ui-kit';

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const newKey = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
  const random = Math.floor(Math.random() * 16);
  return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
});

export default function LaunchScreen() {
  const { role, services, message, busy, appendSong, setMessage } = useSession();
  const [serviceDate, setServiceDate] = useState(today());
  const [serviceType, setServiceType] = useState<ServiceType>('official');
  const [position, setPosition] = useState<Position>('silence');
  const [songInput, setSongInput] = useState('');
  const [draft, setDraft] = useState<PerformanceSubmission | null>(null);

  const currentService = useMemo(
    () => services.find((service) => service.service_date === serviceDate && service.service_type === serviceType && !service.removed_at),
    [services, serviceDate, serviceType],
  );

  if (role === 'read') return <Redirect href={'/(app)/history' as Href} />;

  function advance(from: Position) {
    const nextIndex = Math.min(positions.indexOf(from) + 1, positions.length - 1);
    setPosition(positions[nextIndex]);
  }

  function submit() {
    if (!parseSong(songInput)) {
      setMessage('Use um Hino de 1 a 480 ou Corinho no formato C1 a C6.');
      return;
    }
    const submission = createPerformanceSubmission(songInput, newKey(), { serviceDate, serviceType, position });
    void appendSong(submission).then((saved) => {
      if (!saved) {
        setDraft(submission);
        return;
      }
      setSongInput('');
      setDraft(null);
      advance(submission.position);
    });
  }

  function retry() {
    if (!draft) return;
    const submission = draft;
    void appendSong(submission).then((saved) => {
      if (!saved) return;
      setSongInput('');
      setDraft(null);
      advance(submission.position);
    });
  }

  return <Page>
    {message ? <Notice>{message}</Notice> : null}
    {busy ? <ActivityIndicator color="#235a45" /> : null}
    <Card title="Registrar Execução">
      <Field label="Data (AAAA-MM-DD)" testID="service-date" value={serviceDate} onChangeText={setServiceDate} />
      <PickerRow testIDPrefix="service-type" values={serviceTypes.map((value) => [value, serviceLabels[value]] as const)} selected={serviceType} onSelect={(value) => setServiceType(value as ServiceType)} />
      <PickerRow testIDPrefix="position" values={positions.map((value) => [value, positionLabels[value]] as const)} selected={position} onSelect={(value) => setPosition(value as Position)} />
      <Field label="Hino (ex.: 12) ou Corinho (ex.: C3)" testID="song-input" value={songInput} onChangeText={setSongInput} autoCapitalize="characters" editable={!draft} />
      {draft ? <Text style={{ color: '#183d30', padding: 12, backgroundColor: '#e1eee5', borderRadius: 10 }}>Rascunho pendente: {draft.value} · {serviceLabels[draft.serviceType]} em {draft.serviceDate} · {positionLabels[draft.position]}</Text> : null}
      {!draft ? <Button label={currentService ? 'Confirmar Execução' : 'Criar Culto e confirmar'} testID="submit-performance" onPress={submit} /> : null}
      {draft ? <Button label="Tentar novamente" testID="retry-performance" secondary onPress={retry} /> : null}
    </Card>
  </Page>;
}
