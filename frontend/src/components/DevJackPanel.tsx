import styled, { css } from "styled-components";

import { backend } from "@/backend/bootstrap";
import type { AppState, JackInfo } from "@/types";
import { formatJackIdForDisplay } from "@/labels";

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

const JackGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: ${({ theme }) => theme.space[4]};
`;

const JackButton = styled(Button)<{ $plugged?: boolean; $empty?: boolean }>`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: ${({ theme }) => theme.fontSize.xs};
  padding: ${({ theme }) => theme.space[3]} ${({ theme }) => theme.space[7]};

  ${({ theme, $plugged }) =>
    $plugged &&
    css`
      border-color: ${theme.color.successBorder};
      background: ${theme.color.successBg};
    `}

  ${({ $empty }) =>
    $empty &&
    css`
      opacity: 0.5;
    `}
`;

const JackLabel = styled.span`
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

export default function DevJackPanel({
  jacks,
  onUpdate,
}: {
  jacks: JackInfo[];
  onUpdate: (s: AppState) => void;
}) {
  const toggle = async (j: JackInfo) => {
    const r = await backend.devPlugJack(j.id, !j.plugged);
    if ("state" in r && r.state) onUpdate(r.state);
  };

  return (
    <SectionBlock>
      <SectionTitle>Dev: Buchsen simulieren</SectionTitle>
      <JackGrid>
        {jacks.map((j) => (
          <JackButton
            key={j.id}
            type="button"
            $plugged={j.plugged}
            $empty={!j.plugged}
            onClick={() => void toggle(j)}
            title={formatJackIdForDisplay(j.id)}
          >
            <JackLabel>{formatJackIdForDisplay(j.id)}</JackLabel>
            <span>{j.plugged ? "●" : "○"}</span>
          </JackButton>
        ))}
      </JackGrid>
    </SectionBlock>
  );
}
