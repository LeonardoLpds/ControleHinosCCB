import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/components/ui/typography';
import { formatDateBR } from '@/domain/date';
import { positionLabels, positions, serviceLabels, serviceTypes } from '@/domain/song';
import { formatRehearsalBadge } from '@/lib/rehearsal';
import { BottomSheet } from '@/components/bottom-sheet';
import { DateField } from '@/components/date-field';
import { Keypad } from '@/components/launch/keypad';
import { NumberDisplay } from '@/components/launch/number-display';
import { SelectMenu } from '@/components/launch/select-menu';
import { SongKindTabs } from '@/components/launch/song-kind-tabs';
import { RollingText } from '@/components/launch/rolling-text';
import { MarkForRehearsalSheet } from '@/features/rehearsal/mark-for-rehearsal';
import { useLaunch } from './use-launch';

/** Visual composition of the launch screen. Behavior lives in `useLaunch`. */
export function LaunchScreen() {
  const insets = useSafeAreaInsets();
  const {
    focused,
    openDrawer,
    inputRef,
    serviceDate,
    changeServiceDate,
    serviceType,
    position,
    songKind,
    songInput,
    shakeKey,
    draft,
    openMenu,
    thisServiceSheetOpen,
    rehearsal,
    servicePerformances,
    lastPerformance,
    lastCode,
    invalidNumber,
    canSubmit,
    toggleMenu,
    closeMenu,
    openThisServiceSheet,
    closeThisServiceSheet,
    selectServiceType,
    selectPosition,
    selectSongKind,
    changeSongText,
    submit,
    retry,
    handleKey,
    openRehearsalSheet,
  } = useLaunch();

  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="mx-auto w-full max-w-[520px] flex-1 px-5">
        {/* Cabeçalho: menu, marca e data. */}
        <View className="h-11 flex-row items-center gap-2.5">
          <Pressable
            nativeID={focused ? 'drawer-trigger' : undefined}
            testID={focused ? 'open-drawer' : undefined}
            accessibilityRole="button"
            accessibilityLabel="Abrir menu"
            onPress={openDrawer}
            className="h-11 w-11 items-center justify-center active:opacity-60"
          >
            <View className="gap-1">
              <View className="h-[1.5px] w-[18px] bg-text" />
              <View className="h-[1.5px] w-[18px] bg-text" />
              <View className="h-[1.5px] w-[18px] bg-text" />
            </View>
          </Pressable>
          <Text
            className="text-[12px] text-text"
            style={{ fontFamily: 'SpaceGrotesk', fontWeight: '500', letterSpacing: 2 }}
          >
            HINOS CCB
          </Text>
          <View className="ml-auto">
            <DateField
              variant="plain"
              value={serviceDate}
              label="Data do culto"
              onChange={changeServiceDate}
              testID="service-date"
            />
          </View>
        </View>

        {/* Selects de culto e posição. */}
        <View className="z-10 h-[62px] flex-row items-center">
          <View className="max-w-[220px] flex-1">
            <SelectMenu
              label="CULTO"
              value={serviceType}
              options={serviceTypes.map((value) => ({
                value,
                label: serviceLabels[value],
                testID: `service-type-${value}`,
              }))}
              open={openMenu === 'service'}
              onToggle={() => toggleMenu('service')}
              onSelect={selectServiceType}
              triggerTestID="service-type-trigger"
              panelTestID="service-type-sheet"
              panelMinWidth={250}
            />
          </View>
          <View className="ml-auto">
            <SelectMenu
              label="POSIÇÃO"
              value={position}
              options={positions.map((value) => ({
                value,
                label: positionLabels[value],
                testID: `position-${value}`,
              }))}
              open={openMenu === 'position'}
              onToggle={() => toggleMenu('position')}
              onSelect={selectPosition}
              align="end"
              triggerTestID="position-trigger"
              panelTestID="position-sheet"
              panelMinWidth={190}
              animateValue
            />
          </View>
        </View>

        {/* Entrada do número: abas, display, campo real invisível e mensagens. */}
        <ScrollView
          className="flex-1"
          contentContainerClassName="flex-grow items-center justify-center gap-3"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <SongKindTabs kind={songKind} onChange={selectSongKind} />

          <View className="relative w-full items-center">
            <NumberDisplay value={songInput} invalid={invalidNumber} shakeKey={shakeKey} />
            {/* Campo acessível e alvo do e2e: o teclado do aparelho nunca abre. */}
            <TextInput
              ref={inputRef}
              testID="song-input"
              value={songInput}
              onChangeText={changeSongText}
              onSubmitEditing={submit}
              keyboardType="number-pad"
              inputMode="none"
              maxLength={songKind === 'hymn' ? 3 : 1}
              autoFocus
              showSoftInputOnFocus={false}
              editable={!draft}
              accessibilityLabel={songKind === 'hymn' ? 'Número do hino' : 'Número do coro'}
              className="absolute h-px w-px opacity-0"
            />
          </View>

          {draft ? (
            <View className="w-full items-center gap-1">
              <Text className="text-center text-[11px] text-textTertiary">
                Rascunho pendente: {draft.value} · {serviceLabels[draft.serviceType]} em {formatDateBR(draft.serviceDate)} · {positionLabels[draft.position]}
              </Text>
              <Pressable
                testID="retry-performance"
                accessibilityRole="button"
                onPress={retry}
                className="min-h-11 justify-center px-2 active:opacity-60"
              >
                <Text className="text-[11px] text-text underline">Tentar novamente</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>

        <Keypad onKey={handleKey} disabled={Boolean(draft)} okDisabled={!canSubmit} />

        {/* Rodapé: último lançado do culto e atalho de ensaio. */}
        <View className="h-11 flex-row items-center justify-between">
          <Pressable
            testID="neste-culto-button"
            accessibilityRole="button"
            accessibilityLabel="Ver hinos lançados neste culto"
            onPress={openThisServiceSheet}
            className="min-h-11 flex-row items-center gap-1.5 active:opacity-60"
          >
            <Text
              className="text-[9px] text-textTertiary"
              style={{ fontFamily: 'Archivo', fontWeight: '500', letterSpacing: 1.5 }}
            >
              NESTE CULTO
            </Text>
            {lastCode ? (
              <RollingText
                testID="neste-culto-last"
                value={`· ${lastCode}`}
                textClassName="text-[9px] text-textTertiary"
                textStyle={{ fontFamily: 'Archivo', fontWeight: '500', letterSpacing: 1.5 }}
              />
            ) : null}
            <Text className="text-[9px] text-textTertiary">›</Text>
          </Pressable>
          {lastPerformance ? (
            <Pressable
              testID="mark-rehearsal-button"
              accessibilityRole="button"
              accessibilityLabel={`Marcar ${formatRehearsalBadge(lastPerformance.kind, lastPerformance.number)} para ensaio`}
              onPress={openRehearsalSheet}
              className="min-h-11 justify-center active:opacity-60"
            >
              <Text
                className="text-[9px] text-text"
                style={{ fontFamily: 'Archivo', fontWeight: '500', letterSpacing: 1.5 }}
              >
                MARCAR PARA ENSAIAR ›
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* Fecha o dropdown ao tocar fora; fica abaixo dos selects. */}
        {openMenu ? (
          <Pressable
            className="absolute inset-0 z-[5]"
            onPress={closeMenu}
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        ) : null}
      </View>

      <BottomSheet
        visible={thisServiceSheetOpen}
        onClose={closeThisServiceSheet}
        title="Neste culto"
        testID="neste-culto-sheet"
      >
        {servicePerformances.length === 0 ? (
          <Text className="text-textSecondary text-[14px]">Nenhum hino lançado neste culto.</Text>
        ) : (
          servicePerformances.map((performance) => (
            <View key={performance.id} className="flex-row items-center justify-between gap-3">
              <Text className="text-text text-[14px]">{positionLabels[performance.position]}</Text>
              <Text className="text-text text-[14px] font-semibold">
                {formatRehearsalBadge(performance.kind, performance.number)}
              </Text>
            </View>
          ))
        )}
      </BottomSheet>

      <MarkForRehearsalSheet
        flow={rehearsal}
        title={rehearsal.target ? `Ensaio · ${formatRehearsalBadge(rehearsal.target.kind, rehearsal.target.number)}` : 'Marcar para ensaio'}
        testID="rehearsal-sheet"
        reasonTestID="rehearsal-reason-input"
        errorTestID="rehearsal-error"
        saveTestID="rehearsal-save-button"
        saveLabel={rehearsal.saving ? 'Salvando…' : 'Salvar'}
      />
    </View>
  );
}
