import { useEffect, useState } from "react";
import styled from "styled-components";

import ChannelEditor from "./components/ChannelEditor";
import DevicePanel from "./components/DevicePanel";
import DevJackPanel from "./components/DevJackPanel";
import InactiveChannelSection from "./components/InactiveChannelSection";
import PresetBar from "./components/PresetBar";
import SettingsPanel from "./components/SettingsPanel";
import { useAppState } from "./hooks/useAppState";
import { useInactiveChannelsMeta } from "./hooks/useInactiveChannelsMeta";
import { userIndex1 } from "./labels";

const Title = styled.h1`
  font-size: ${({ theme }) => theme.fontSize.title};
  font-weight: ${({ theme }) => theme.fontWeight.semibold};
  margin: ${({ theme }) => theme.space.none} ${({ theme }) => theme.space.none}
    ${({ theme }) => theme.space[12]};
`;

const SectionTitle = styled.h2`
  font-size: ${({ theme }) => theme.fontSize.xl};
  font-weight: ${({ theme }) => theme.fontWeight.medium};
  margin: ${({ theme }) => theme.space[15]} ${({ theme }) => theme.space.none}
    ${({ theme }) => theme.space[7]};
  color: ${({ theme }) => theme.color.textHeadingSecondary};
`;

const SectionBlock = styled.section`
  margin-bottom: ${({ theme }) => theme.space[15]};
`;

const StatusText = styled.p`
  font-size: ${({ theme }) => theme.fontSize.sm2};
  color: ${({ theme }) => theme.color.textMuted};
  margin: ${({ theme }) => theme.space.none};
`;

const ErrorText = styled(StatusText)`
  color: ${({ theme }) => theme.color.error};
`;

const ModalBackdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: ${({ theme }) => theme.zIndex.modal};
  background: ${({ theme }) => theme.color.overlay};
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: ${({ theme }) => theme.space[16]} ${({ theme }) => theme.space[12]};
  overflow-y: auto;
`;

const ModalPanel = styled.div`
  width: min(100%, ${({ theme }) => theme.size.modalMax});
  background: ${({ theme }) => theme.color.bgElevated};
  border: ${({ theme }) => theme.space.px} solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.lg};
  box-shadow: 0 ${({ theme }) => theme.space[10]} ${({ theme }) => theme.space[12]}
    ${({ theme }) => theme.color.shadowModal};
`;

const ModalHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => theme.space[9]} ${({ theme }) => theme.space[10]};
  border-bottom: ${({ theme }) => theme.space.px} solid ${({ theme }) => theme.color.border};

  h3 {
    margin: ${({ theme }) => theme.space.none};
    font-size: ${({ theme }) => theme.fontSize.lg};
    font-weight: ${({ theme }) => theme.fontWeight.medium};
  }
`;

const ModalCloseButton = styled.button`
  font-size: ${({ theme }) => theme.fontSize.xxl};
  line-height: 1;
  padding: ${({ theme }) => theme.space[3]} ${({ theme }) => theme.space[6]};
  border: none;
  background: ${({ theme }) => theme.color.transparent};
  color: ${({ theme }) => theme.color.modalClose};
  cursor: pointer;
  font: inherit;

  &:hover {
    color: ${({ theme }) => theme.color.text};
  }
`;

const ModalBody = styled.div`
  padding: ${({ theme }) => theme.space[10]};
`;

export default function App() {
  const { state, presets, error, setError, refreshPresets, updateState } = useAppState();
  const [setupChannelId, setSetupChannelId] = useState<number | null>(null);
  const [autoConfigPossible, setAutoConfigPossible] = useState<boolean | null>(null);

  const { disabledSorted, firstInactive, firstInactiveId, autoconfigStateKey } =
    useInactiveChannelsMeta(state);

  useEffect(() => {
    if (setupChannelId == null) return;
    if (disabledSorted.length === 0) {
      setSetupChannelId(null);
      return;
    }
    if (firstInactiveId !== undefined && setupChannelId !== firstInactiveId) {
      setSetupChannelId(null);
    }
  }, [setupChannelId, disabledSorted.length, firstInactiveId]);

  useEffect(() => {
    if (autoConfigPossible === false && setupChannelId != null) {
      setSetupChannelId(null);
    }
  }, [autoConfigPossible, setupChannelId]);

  if (!state) {
    return <StatusText>{error ?? "Lade…"}</StatusText>;
  }

  const enabledChannels = state.channels.filter((c) => c.enabled);

  const setupChannel =
    setupChannelId != null ? state.channels.find((c) => c.id === setupChannelId) : undefined;

  return (
    <>
      <Title>Guitar Router</Title>
      {error && <ErrorText>{error}</ErrorText>}

      <SectionBlock>
        <SectionTitle>Kanäle</SectionTitle>
        {enabledChannels.map((ch) => (
          <ChannelEditor
            key={ch.id}
            channel={ch}
            state={state}
            onUpdate={updateState}
            onError={setError}
          />
        ))}

        {firstInactive != null && (
          <InactiveChannelSection
            disabledSorted={disabledSorted}
            firstInactive={firstInactive}
            firstInactiveId={firstInactiveId}
            autoconfigStateKey={autoconfigStateKey}
            autoConfigPossible={autoConfigPossible}
            setAutoConfigPossible={setAutoConfigPossible}
            onOpenInactiveSetup={setSetupChannelId}
          />
        )}
      </SectionBlock>

      {setupChannelId !== null && setupChannel && (
        <ModalBackdrop role="presentation" onClick={() => setSetupChannelId(null)}>
          <ModalPanel
            role="dialog"
            aria-modal="true"
            aria-labelledby="channel-setup-title"
            onClick={(e) => e.stopPropagation()}
          >
            <ModalHeader>
              <h3 id="channel-setup-title">Kanal {userIndex1(setupChannelId)}</h3>
              <ModalCloseButton
                type="button"
                onClick={() => setSetupChannelId(null)}
                aria-label="Schließen"
              >
                ×
              </ModalCloseButton>
            </ModalHeader>
            <ModalBody>
              <ChannelEditor
                channel={setupChannel}
                state={state}
                onUpdate={(s) => {
                  updateState(s);
                  if (s.channels.find((c) => c.id === setupChannelId)?.enabled) {
                    setSetupChannelId(null);
                  }
                }}
                onError={setError}
              />
            </ModalBody>
          </ModalPanel>
        </ModalBackdrop>
      )}

      <DevicePanel state={state} onUpdate={updateState} />

      <PresetBar presets={presets} onUpdate={updateState} onRefresh={refreshPresets} />

      <SettingsPanel tolerancePercent={state.tolerance_percent} onUpdate={updateState} />

      <DevJackPanel jacks={state.jacks} onUpdate={updateState} />
    </>
  );
}
