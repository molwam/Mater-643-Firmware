import { useState } from "react";
import styled, { css } from "styled-components";

import { backend } from "@/backend/bootstrap";
import type { AppState } from "@/types";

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

const NarrowNumberInput = styled(Input)`
  width: ${({ theme }) => theme.size.inputNarrow};
`;

const FieldInline = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space[7]};
  flex-wrap: wrap;

  label {
    font-size: ${({ theme }) => theme.fontSize.sm2};
    color: ${({ theme }) => theme.color.textHeadingSecondary};
  }
`;

export default function SettingsPanel({
  tolerancePercent,
  onUpdate,
}: {
  tolerancePercent: number;
  onUpdate: (s: AppState) => void;
}) {
  const [val, setVal] = useState(String(tolerancePercent));

  const save = async () => {
    const n = parseFloat(val);
    if (isNaN(n) || n < 0 || n > 100) return;
    const r = await backend.patchTolerance(n);
    if ("state" in r && r.state) onUpdate(r.state);
  };

  return (
    <SectionBlock>
      <SectionTitle>Einstellungen</SectionTitle>
      <FieldInline>
        <label>Impedanz-Toleranz</label>
        <NarrowNumberInput
          type="number"
          min={0}
          max={100}
          step={1}
          value={val}
          onChange={(e) => setVal(e.target.value)}
        />
        <span>%</span>
        <Button type="button" onClick={() => void save()}>
          Übernehmen
        </Button>
      </FieldInline>
    </SectionBlock>
  );
}
