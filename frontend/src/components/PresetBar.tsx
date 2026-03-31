import { useState } from "react";
import styled, { css } from "styled-components";

import { backend } from "@/backend/bootstrap";
import type { AppState, Preset } from "@/types";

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

const PresetsRow = styled.div<{ $stack?: boolean }>`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space[7]};
  align-items: center;
  ${({ $stack, theme }) =>
    $stack &&
    css`
      margin-top: ${theme.space[7]};
    `}

  ${Input} {
    min-width: ${({ theme }) => theme.size.presetInputMin};
  }
`;

const PresetChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.none};

  & > ${Button}:first-of-type {
    border-radius: ${({ theme }) => theme.radius.sm} 0 0 ${({ theme }) => theme.radius.sm};
  }
`;

const PresetDeleteButton = styled(Button)`
  border-radius: 0 ${({ theme }) => theme.radius.sm} ${({ theme }) => theme.radius.sm} 0;
  border-left: none;
  font-size: ${({ theme }) => theme.fontSize.md2};
  padding: ${({ theme }) => theme.space[3]} ${({ theme }) => theme.space[5]};
  color: ${({ theme }) => theme.color.danger};

  &:hover {
    background: ${({ theme }) => theme.color.dangerHoverBg};
  }
`;

export default function PresetBar({
  presets,
  onUpdate,
  onRefresh,
}: {
  presets: Preset[];
  onUpdate: (s: AppState) => void;
  onRefresh: () => void;
}) {
  const [name, setName] = useState("");

  const save = async () => {
    const n = name.trim();
    if (!n) return;
    const r = await backend.createPreset(n);
    if ("ok" in r && r.ok) {
      setName("");
      onRefresh();
    }
  };

  const apply = async (id: number) => {
    const r = await backend.applyPreset(id);
    if ("state" in r && r.state) onUpdate(r.state);
  };

  const remove = async (id: number) => {
    await backend.deletePreset(id);
    onRefresh();
  };

  return (
    <SectionBlock>
      <SectionTitle>Presets</SectionTitle>
      <PresetsRow>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Preset-Name"
          aria-label="Preset-Name"
          onKeyDown={(e) => {
            if (e.key === "Enter") void save();
          }}
        />
        <Button type="button" onClick={() => void save()}>
          Speichern
        </Button>
      </PresetsRow>
      <PresetsRow $stack>
        {presets.map((p) => (
          <PresetChip key={p.id}>
            <Button type="button" onClick={() => void apply(p.id)}>
              {p.name}
            </Button>
            <PresetDeleteButton type="button" onClick={() => void remove(p.id)} title="Löschen">
              ×
            </PresetDeleteButton>
          </PresetChip>
        ))}
      </PresetsRow>
    </SectionBlock>
  );
}
