import styled, { css } from "styled-components";

import { backend } from "@/backend/bootstrap";
import type { AppState, ChannelConfig } from "@/types";
import { extractApiError } from "@/types";
import { useChannelAvailability } from "@/hooks/useChannelAvailability";
import { findOtherEnabledWithSamePreamp, useChannelConflict } from "@/hooks/useChannelConflict";
import { useChannelSave } from "@/hooks/useChannelSave";
import { unitLabel, userIndex1 } from "@/labels";
import ConflictDialog, { DialogBody } from "@/components/ConflictDialog";

const controlBase = css`
  font-family: inherit;
  font-size: inherit;
  color: inherit;
  border-radius: ${({ theme }) => theme.radius.sm};
  border: ${({ theme }) => theme.space.px} solid ${({ theme }) => theme.color.controlBorder};
  background: ${({ theme }) => theme.color.controlBg};
  padding: ${({ theme }) => theme.space[3]} ${({ theme }) => theme.space[8]};
`;

const Input = styled.input`
  ${controlBase}
  cursor: text;
`;

const Select = styled.select`
  ${controlBase}
  cursor: pointer;
`;

const SectionHeading = styled.h3`
  font-size: ${({ theme }) => theme.fontSize.md2};
  font-weight: ${({ theme }) => theme.fontWeight.medium};
  margin: ${({ theme }) => theme.space.none};
`;

const ChannelCard = styled.div`
  background: ${({ theme }) => theme.color.surfaceMuted};
  border: ${({ theme }) => theme.space.px} solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  padding: ${({ theme }) => theme.space[10]};
  margin-bottom: ${({ theme }) => theme.space[7]};
`;

const ChannelHeader = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space[10]};

  h3 {
    margin: ${({ theme }) => theme.space.none};
    font-size: ${({ theme }) => theme.fontSize.md2};
    font-weight: ${({ theme }) => theme.fontWeight.medium};
  }

  label {
    font-size: ${({ theme }) => theme.fontSize.sm2};
    display: flex;
    align-items: center;
    gap: ${({ theme }) => theme.space[3]};
  }
`;

const ChannelHint = styled.p`
  font-size: ${({ theme }) => theme.fontSize.sm};
  color: ${({ theme }) => theme.color.textHint};
  margin: ${({ theme }) => theme.space[4]} ${({ theme }) => theme.space.none}
    ${({ theme }) => theme.space.none};
  line-height: ${({ theme }) => theme.lineHeight.tight};
`;

const ChannelBody = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space[10]};
  margin-top: ${({ theme }) => theme.space[7]};
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space[1]};
  min-width: 140px;

  label {
    font-size: ${({ theme }) => theme.fontSize.xs};
    color: ${({ theme }) => theme.color.textLabel};
  }

  ${Select} {
    font-size: ${({ theme }) => theme.fontSize.sm2};
  }
`;

const SpeakerChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space[3]};
`;

const Chip = styled.button<{
  $active?: boolean;
  $warn?: boolean;
  $disabled?: boolean;
}>`
  font-size: ${({ theme, $warn }) => ($warn ? theme.fontSize.xs : theme.fontSize.sm)};
  padding: ${({ theme }) => theme.space[2]} ${({ theme }) => theme.space[7]};
  border-radius: ${({ theme }) => theme.radius.pill};
  border: ${({ theme }) => theme.space.px} solid ${({ theme }) => theme.color.controlBorder};
  background: ${({ theme }) => theme.color.controlBg};
  color: ${({ theme }) => theme.color.text};
  cursor: pointer;
  font-family: inherit;

  &:hover {
    background: ${({ theme }) => theme.color.controlHover};
  }

  ${({ theme, $active }) =>
    $active &&
    css`
      border-color: ${theme.color.successBorder};
      background: ${theme.color.successBg};
    `}

  ${({ $disabled }) =>
    $disabled &&
    css`
      opacity: 0.4;
      cursor: not-allowed;
    `}

  ${({ theme, $warn }) =>
    $warn &&
    css`
      border-color: ${theme.color.warnBorder};
      background: ${theme.color.warnChipBg};
      cursor: pointer;

      &:hover {
        background: ${theme.color.warnChipHover};
      }
    `}
`;

export default function ChannelEditor({
  channel,
  state,
  onUpdate,
  onError,
}: {
  channel: ChannelConfig;
  state: AppState;
  onUpdate: (s: AppState) => void;
  onError: (msg: string) => void;
}) {
  const save = useChannelSave(channel, onUpdate, onError);
  const {
    availableAmpsPreamp,
    availableAmpsPoweramp,
    availableSpeakers,
    availableExtFx,
    availableGuitars,
    usedPreamps,
    usedPoweramps,
    usedExtFx,
    usedSpeakers,
    orphanSpeakerSlots,
  } = useChannelAvailability(state, channel);

  const {
    ampConflict,
    extFxConflict,
    splitAmps,
    setSplitAmps,
    setPendingUnifiedFromSplit,
    handlePreampChange,
    handleUnifiedAmpChange,
    handlePowerampChange,
    handleExtFxChange,
    applySwap,
    applyDeactivateOther,
    applyExtFxSwap,
    applyExtFxDeactivateOther,
    cancelAmpConflict,
    setAmpConflict,
    setExtFxConflict,
  } = useChannelConflict(channel, state, onUpdate, onError, save);

  const toggleSpeaker = (slot: number) => {
    const current = channel.speaker_slots;
    const next = current.includes(slot) ? current.filter((s) => s !== slot) : [...current, slot];
    void save({ speaker_slots: next });
  };

  const canEnable =
    channel.guitar_input_slot != null &&
    channel.poweramp_amp_slot != null &&
    channel.speaker_slots.length > 0;

  const onToggleEnabled = (next: boolean) => {
    if (!next) {
      void save({ enabled: false });
      return;
    }
    if (canEnable) {
      void save({ enabled: true });
      return;
    }
    void (async () => {
      const r = await backend.postAutoConfig(channel.id);
      if ("state" in r && r.state) {
        onUpdate(r.state);
        onError("");
        return;
      }
      const fallback =
        "Automatische Konfiguration nicht möglich. Stecker und Impedanz prüfen (Poweramp, Lautsprecher).";
      onError(
        extractApiError(
          r as { detail?: string | Array<{ message?: string; code?: string }> },
          fallback,
        ),
      );
    })();
  };

  const conflictAmpName =
    ampConflict != null
      ? unitLabel(
          "amp",
          ampConflict.selectedAmpSlot,
          state.amps.find((a) => a.slot === ampConflict.selectedAmpSlot)?.name,
        )
      : "";

  return (
    <ChannelCard>
      <ChannelHeader>
        <SectionHeading>Kanal {userIndex1(channel.id)}</SectionHeading>
        <label>
          <Input
            type="checkbox"
            checked={channel.enabled}
            onChange={(e) => onToggleEnabled(e.target.checked)}
          />
          Aktiv
        </label>
      </ChannelHeader>
      {!channel.enabled && !canEnable && (
        <ChannelHint>
          Manuell konfigurieren oder <strong>Aktiv</strong> wählen — es wird die erste gültige
          Konfiguration gesucht (bevorzugt gleicher Amp für Preamp+Poweramp, mit Ext-FX wenn
          möglich).
        </ChannelHint>
      )}

      <ChannelBody>
        <Field>
          <label>Gitarre</label>
          <Select
            value={channel.guitar_input_slot ?? ""}
            onChange={(e) =>
              void save({ guitar_input_slot: e.target.value ? Number(e.target.value) : null })
            }
          >
            <option value="">—</option>
            {availableGuitars.map((g) => (
              <option key={g.slot} value={g.slot}>
                {unitLabel("guitar", g.slot, g.name)}
              </option>
            ))}
          </Select>
        </Field>

        <Field>
          <label>
            <Input
              type="checkbox"
              checked={splitAmps}
              onChange={(e) => {
                const next = e.target.checked;
                if (next) {
                  setSplitAmps(true);
                  setPendingUnifiedFromSplit(false);
                  return;
                }
                const base = channel.poweramp_amp_slot ?? channel.preamp_amp_slot;
                if (base == null) {
                  setSplitAmps(false);
                  void save({ preamp_amp_slot: null, poweramp_amp_slot: null });
                  return;
                }
                const a = state.amps.find((x) => x.slot === base);
                const derivedPreamp = a?.has_fx_loop ? base : null;
                if (derivedPreamp != null) {
                  const otherPre = findOtherEnabledWithSamePreamp(state, channel.id, derivedPreamp);
                  if (otherPre) {
                    setAmpConflict({
                      role: "preamp",
                      selectedAmpSlot: derivedPreamp,
                      other: otherPre,
                    });
                    setPendingUnifiedFromSplit(true);
                    return;
                  }
                }
                setSplitAmps(false);
                void save({ poweramp_amp_slot: base, preamp_amp_slot: derivedPreamp });
              }}
            />{" "}
            Preamp/Poweramp getrennt wählen
          </label>
        </Field>

        {!splitAmps ? (
          <Field>
            <label>Amp</label>
            <Select
              value={channel.poweramp_amp_slot ?? ""}
              onChange={(e) => handleUnifiedAmpChange(e.target.value)}
            >
              <option value="">—</option>
              {availableAmpsPoweramp.map((a) => (
                <option key={a.slot} value={a.slot}>
                  {unitLabel("amp", a.slot, a.name)}
                  {usedPoweramps.has(a.slot) ? " (belegt)" : ""}
                  {a.has_fx_loop ? " [FX]" : ""}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <>
            <Field>
              <label>Preamp</label>
              <Select
                value={channel.preamp_amp_slot ?? ""}
                onChange={(e) => handlePreampChange(e.target.value)}
              >
                <option value="">— (kein Preamp)</option>
                {availableAmpsPreamp.map((a) => (
                  <option key={a.slot} value={a.slot}>
                    {unitLabel("amp", a.slot, a.name)}
                    {usedPreamps.has(a.slot) ? " (belegt)" : ""}
                  </option>
                ))}
              </Select>
            </Field>

            <Field>
              <label>Poweramp</label>
              <Select
                value={channel.poweramp_amp_slot ?? ""}
                onChange={(e) => handlePowerampChange(e.target.value)}
              >
                <option value="">—</option>
                {availableAmpsPoweramp.map((a) => (
                  <option key={a.slot} value={a.slot}>
                    {unitLabel("amp", a.slot, a.name)}
                    {usedPoweramps.has(a.slot) ? " (belegt)" : ""}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}

        <Field>
          <label>Ext FX Loop</label>
          <Select
            value={channel.ext_fx_loop_slot ?? ""}
            onChange={(e) => handleExtFxChange(e.target.value)}
          >
            <option value="">— (kein Ext FX)</option>
            {availableExtFx.map((fx) => (
              <option key={fx.slot} value={fx.slot}>
                {unitLabel("ext_fx", fx.slot, fx.name)}
                {usedExtFx.has(fx.slot) ? " (belegt)" : ""}
              </option>
            ))}
          </Select>
        </Field>

        <Field>
          <label>Lautsprecher</label>
          <SpeakerChips>
            {orphanSpeakerSlots.map((slot) => {
              const spk = state.speakers.find((x) => x.slot === slot);
              return (
                <Chip
                  key={`orphan-${slot}`}
                  type="button"
                  $warn
                  title="Aus Konfiguration entfernen (nicht mehr nutzbar)"
                  onClick={() => toggleSpeaker(slot)}
                >
                  {spk
                    ? unitLabel("speaker", spk.slot, spk.name)
                    : `Lautsprecher ${userIndex1(slot)}`}{" "}
                  (nicht verfügbar — tippen zum Entfernen)
                </Chip>
              );
            })}
            {availableSpeakers.map((s) => {
              const active = channel.speaker_slots.includes(s.slot);
              const takenElsewhere = usedSpeakers.has(s.slot);
              return (
                <Chip
                  key={s.slot}
                  type="button"
                  $active={active}
                  $disabled={takenElsewhere && !active}
                  disabled={takenElsewhere && !active}
                  onClick={() => toggleSpeaker(s.slot)}
                >
                  {unitLabel("speaker", s.slot, s.name)}
                  {` ${s.ohm_class}Ω`}
                  {takenElsewhere && !active ? " (belegt)" : ""}
                </Chip>
              );
            })}
          </SpeakerChips>
        </Field>
      </ChannelBody>

      {ampConflict && (
        <ConflictDialog
          titleId="amp-conflict-title"
          title="Amp bereits belegt"
          otherChannelUserIndex={userIndex1(ampConflict.other.id)}
          onSwap={() => void applySwap()}
          onDeactivateOther={() => void applyDeactivateOther()}
          onCancel={cancelAmpConflict}
        >
          <DialogBody>
            <strong>{conflictAmpName}</strong> wird als{" "}
            <strong>{ampConflict.role === "preamp" ? "Preamp" : "Poweramp"}</strong> in Kanal{" "}
            <strong>{userIndex1(ampConflict.other.id)}</strong> bereits verwendet.
          </DialogBody>
          <DialogBody>
            Möchtest du den {ampConflict.role === "preamp" ? "Preamp" : "Poweramp"} mit Kanal{" "}
            {userIndex1(ampConflict.other.id)} tauschen oder Kanal{" "}
            {userIndex1(ampConflict.other.id)} deaktivieren?
          </DialogBody>
        </ConflictDialog>
      )}

      {extFxConflict && (
        <ConflictDialog
          titleId="ext-fx-conflict-title"
          title="Ext-FX Loop bereits belegt"
          otherChannelUserIndex={userIndex1(extFxConflict.other.id)}
          onSwap={() => void applyExtFxSwap()}
          onDeactivateOther={() => void applyExtFxDeactivateOther()}
          onCancel={() => setExtFxConflict(null)}
        >
          <DialogBody>
            <strong>
              {unitLabel(
                "ext_fx",
                extFxConflict.selectedExtFxSlot,
                state.ext_fx_loops.find((x) => x.slot === extFxConflict.selectedExtFxSlot)?.name ??
                  "",
              )}
            </strong>{" "}
            wird in Kanal <strong>{userIndex1(extFxConflict.other.id)}</strong> bereits verwendet.
          </DialogBody>
          <DialogBody>
            Möchtest du die Ext-FX-Loop mit Kanal {userIndex1(extFxConflict.other.id)} tauschen oder
            Kanal {userIndex1(extFxConflict.other.id)} deaktivieren?
          </DialogBody>
        </ConflictDialog>
      )}
    </ChannelCard>
  );
}
