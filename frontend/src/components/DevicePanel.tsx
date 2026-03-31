import { useState, type ReactNode } from "react";
import styled, { css } from "styled-components";

import { backend } from "@/backend/bootstrap";
import type {
  AmpSlot,
  AppState,
  ExtFxLoopSlot,
  GuitarInput,
  JackInfo,
  OhmClass,
  SpeakerSlot,
} from "@/types";
import { useEditableName } from "@/hooks/useEditableName";
import { userIndex1 } from "@/labels";
import { jackPlugged } from "@/utils";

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

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: ${({ theme }) => theme.space[7]};
`;

const Card = styled.div<{ $dimmed?: boolean }>`
  background: ${({ theme }) => theme.color.surface};
  border: ${({ theme }) => theme.space.px} solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  padding: ${({ theme }) => theme.space[9]} ${({ theme }) => theme.space[10]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space[4]};
  ${({ $dimmed }) =>
    $dimmed &&
    css`
      opacity: 0.45;
    `}
`;

const CardHeader = styled.header`
  font-size: ${({ theme }) => theme.fontSize.xs};
  color: ${({ theme }) => theme.color.textLabel};
`;

const badgeBase = css`
  font-size: ${({ theme }) => theme.fontSize.xs};
  padding: ${({ theme }) => theme.space[0.5]} ${({ theme }) => theme.space[5]};
  border-radius: ${({ theme }) => theme.radius.xs};
`;

const BadgeOk = styled.span`
  ${badgeBase}
  background: ${({ theme }) => theme.color.successBg};
  color: ${({ theme }) => theme.color.successText};
`;

const BadgeWarn = styled.span`
  ${badgeBase}
  background: ${({ theme }) => theme.color.warnBg};
  color: ${({ theme }) => theme.color.warnText};
`;

const controlBase = css`
  font-family: inherit;
  font-size: inherit;
  color: inherit;
  border-radius: ${({ theme }) => theme.radius.sm};
  border: ${({ theme }) => theme.space.px} solid ${({ theme }) => theme.color.controlBorder};
  background: ${({ theme }) => theme.color.controlBg};
  padding: ${({ theme }) => theme.space[3]} ${({ theme }) => theme.space[8]};
`;

const Button = styled.button`
  ${controlBase}
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.color.controlHover};
  }
`;

const Input = styled.input`
  ${controlBase}
  cursor: text;
`;

const Select = styled.select`
  ${controlBase}
  cursor: pointer;
`;

const PowerButton = styled(Button)<{ $on?: boolean }>`
  font-size: ${({ theme }) => theme.fontSize.xs};
  margin-top: ${({ theme }) => theme.space[2]};
  ${({ theme, $on }) =>
    $on &&
    css`
      border-color: ${theme.color.successBorder};
      background: ${theme.color.successBg};
    `}

  &:hover {
    background: ${({ theme, $on }) =>
      $on ? theme.color.primaryHoverBg : theme.color.controlHover};
  }
`;

const NameDisplay = styled.div`
  font-size: ${({ theme }) => theme.fontSize.sm2};
  cursor: pointer;
  min-height: 1.5em;

  &:hover {
    color: ${({ theme }) => theme.color.accentLink};
  }
`;

const NameEdit = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.space[3]};
  width: 100%;

  ${Input} {
    flex: 1;
    min-width: 0;
    font-size: ${({ theme }) => theme.fontSize.sm2};
  }

  ${Button} {
    flex: 0 0 auto;
  }
`;

const Muted = styled.span`
  color: ${({ theme }) => theme.color.textPlaceholder};
  font-style: italic;
`;

const ImpedanceRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.space[3]};
  align-items: center;

  ${Select} {
    font-size: ${({ theme }) => theme.fontSize.sm};
  }

  ${Button} {
    font-size: ${({ theme }) => theme.fontSize.sm};
  }
`;

function OhmBadge({ ohm, confirmed }: { ohm: OhmClass | null; confirmed: boolean }) {
  if (!ohm) return <BadgeWarn>Ω?</BadgeWarn>;
  if (!confirmed) return <BadgeWarn>{ohm}Ω unbestätigt</BadgeWarn>;
  return <BadgeOk>{ohm}Ω</BadgeOk>;
}

function ImpedanceConfirm({
  kind,
  slot,
  current,
  onDone,
}: {
  kind: string;
  slot: number;
  current: OhmClass | null;
  onDone: (s: AppState) => void;
}) {
  const [sel, setSel] = useState<OhmClass>(current ?? 8);
  const confirm = async () => {
    const r = await backend.patchDevice(kind, slot, { ohm_class: sel, ohm_confirmed: true });
    if ("state" in r) onDone(r.state);
  };
  return (
    <ImpedanceRow>
      <Select value={sel} onChange={(e) => setSel(Number(e.target.value) as OhmClass)}>
        <option value={4}>4 Ω</option>
        <option value={8}>8 Ω</option>
        <option value={16}>16 Ω</option>
      </Select>
      <Button type="button" onClick={() => void confirm()}>
        Bestätigen
      </Button>
    </ImpedanceRow>
  );
}

function DeviceNameBlock({
  kind,
  slot,
  currentName,
  onUpdate,
}: {
  kind: string;
  slot: number;
  currentName: string;
  onUpdate: (s: AppState) => void;
}) {
  const { editing, name, setName, saveName, startEdit } = useEditableName(
    kind,
    slot,
    currentName,
    onUpdate,
  );

  return editing ? (
    <NameEdit>
      <Input value={name} onChange={(e) => setName(e.target.value)} />
      <Button type="button" onClick={() => void saveName()}>
        OK
      </Button>
    </NameEdit>
  ) : (
    <NameDisplay onClick={startEdit}>{currentName || <Muted>Name vergeben…</Muted>}</NameDisplay>
  );
}

function DeviceCard({
  header,
  plugged,
  kind,
  slot,
  currentName,
  onUpdate,
  children,
}: {
  header: ReactNode;
  plugged: boolean;
  kind: string;
  slot: number;
  currentName: string;
  onUpdate: (s: AppState) => void;
  children?: ReactNode;
}) {
  return (
    <Card $dimmed={!plugged}>
      <CardHeader>{header}</CardHeader>
      <DeviceNameBlock kind={kind} slot={slot} currentName={currentName} onUpdate={onUpdate} />
      {children}
    </Card>
  );
}

function AmpCard({
  amp,
  jacks,
  onUpdate,
}: {
  amp: AmpSlot;
  jacks: JackInfo[];
  onUpdate: (s: AppState) => void;
}) {
  const plugged = jackPlugged(jacks, "amp", amp.slot, "amp_signal_out");

  const togglePower = async () => {
    const next = amp.power_mode === "auto" ? "forced_on" : "auto";
    const r = await backend.patchAmpPowerMode(amp.slot, next);
    if ("state" in r) onUpdate(r.state);
  };

  return (
    <DeviceCard
      header={
        <>
          Amp {userIndex1(amp.slot)}
          {plugged ? "" : " (kein Stecker)"}
          {amp.has_fx_loop ? " [FX]" : ""}
        </>
      }
      plugged={plugged}
      kind="amp"
      slot={amp.slot}
      currentName={amp.name}
      onUpdate={onUpdate}
    >
      {plugged && <OhmBadge ohm={amp.ohm_class} confirmed={amp.ohm_confirmed} />}
      {plugged && !amp.ohm_confirmed && (
        <ImpedanceConfirm kind="amp" slot={amp.slot} current={amp.ohm_class} onDone={onUpdate} />
      )}
      <PowerButton
        type="button"
        $on={amp.power_mode === "forced_on"}
        onClick={() => void togglePower()}
      >
        {amp.power_mode === "forced_on" ? "Dauerhaft AN" : "Auto"}
      </PowerButton>
    </DeviceCard>
  );
}

function GuitarInputCard({
  input,
  jacks,
  onUpdate,
}: {
  input: GuitarInput;
  jacks: JackInfo[];
  onUpdate: (s: AppState) => void;
}) {
  const plugged = jackPlugged(jacks, "guitar_input", input.slot, "guitar_in");
  return (
    <DeviceCard
      header={
        <>
          Gitarre {userIndex1(input.slot)}
          {plugged ? "" : " (kein Stecker)"}
        </>
      }
      plugged={plugged}
      kind="guitar_input"
      slot={input.slot}
      currentName={input.name}
      onUpdate={onUpdate}
    />
  );
}

function ExtFxLoopCard({
  fx,
  jacks,
  onUpdate,
}: {
  fx: ExtFxLoopSlot;
  jacks: JackInfo[];
  onUpdate: (s: AppState) => void;
}) {
  const plugged =
    jackPlugged(jacks, "ext_fx_loop", fx.slot, "ext_fx_send") &&
    jackPlugged(jacks, "ext_fx_loop", fx.slot, "ext_fx_return");
  return (
    <DeviceCard
      header={
        <>
          Ext FX Loop {userIndex1(fx.slot)}
          {plugged ? "" : " (kein Stecker)"}
        </>
      }
      plugged={plugged}
      kind="ext_fx_loop"
      slot={fx.slot}
      currentName={fx.name}
      onUpdate={onUpdate}
    />
  );
}

function SpeakerCard({
  spk,
  jacks,
  onUpdate,
}: {
  spk: SpeakerSlot;
  jacks: JackInfo[];
  onUpdate: (s: AppState) => void;
}) {
  const plugged = jackPlugged(jacks, "speaker", spk.slot, "speaker_out");
  return (
    <DeviceCard
      header={
        <>
          Lautsprecher {userIndex1(spk.slot)}
          {plugged ? "" : " (kein Stecker)"}
        </>
      }
      plugged={plugged}
      kind="speaker"
      slot={spk.slot}
      currentName={spk.name}
      onUpdate={onUpdate}
    >
      {plugged && <OhmBadge ohm={spk.ohm_class} confirmed={spk.ohm_confirmed} />}
      {plugged && !spk.ohm_confirmed && (
        <ImpedanceConfirm
          kind="speaker"
          slot={spk.slot}
          current={spk.ohm_class}
          onDone={onUpdate}
        />
      )}
    </DeviceCard>
  );
}

export default function DevicePanel({
  state,
  onUpdate,
}: {
  state: AppState;
  onUpdate: (s: AppState) => void;
}) {
  return (
    <SectionBlock>
      <SectionTitle>Gitarren-Inputs</SectionTitle>
      <Grid>
        {state.guitar_inputs.map((g) => (
          <GuitarInputCard key={g.slot} input={g} jacks={state.jacks} onUpdate={onUpdate} />
        ))}
      </Grid>

      <SectionTitle>Verstärker</SectionTitle>
      <Grid>
        {state.amps.map((a) => (
          <AmpCard key={a.slot} amp={a} jacks={state.jacks} onUpdate={onUpdate} />
        ))}
      </Grid>

      <SectionTitle>Externe FX-Loops</SectionTitle>
      <Grid>
        {state.ext_fx_loops.map((fx) => (
          <ExtFxLoopCard key={fx.slot} fx={fx} jacks={state.jacks} onUpdate={onUpdate} />
        ))}
      </Grid>

      <SectionTitle>Lautsprecher</SectionTitle>
      <Grid>
        {state.speakers.map((s) => (
          <SpeakerCard key={s.slot} spk={s} jacks={state.jacks} onUpdate={onUpdate} />
        ))}
      </Grid>
    </SectionBlock>
  );
}
