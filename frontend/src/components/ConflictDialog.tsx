import styled, { css } from "styled-components";

const DialogBackdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: ${({ theme }) => theme.zIndex.dialog};
  background: ${({ theme }) => theme.color.overlayLight};
  display: flex;
  align-items: center;
  justify-content: center;
  padding: ${({ theme }) => theme.space[12]};
`;

const DialogPanel = styled.div`
  max-width: ${({ theme }) => theme.size.dialogMax};
  max-height: 90vh;
  overflow: auto;
  background: ${({ theme }) => theme.color.surface};
  border: ${({ theme }) => theme.space.px} solid ${({ theme }) => theme.color.borderStrong};
  border-radius: ${({ theme }) => theme.radius.lg};
  padding: ${({ theme }) => theme.space[12]} ${({ theme }) => theme.space[13]};

  h3 {
    margin: ${({ theme }) => theme.space.none} ${({ theme }) => theme.space.none}
      ${({ theme }) => theme.space[7]};
    font-size: ${({ theme }) => theme.fontSize.lg};
    font-weight: ${({ theme }) => theme.fontWeight.medium};
  }
`;

const DialogBody = styled.p`
  margin: ${({ theme }) => theme.space.none} ${({ theme }) => theme.space.none}
    ${({ theme }) => theme.space[7]};
  font-size: ${({ theme }) => theme.fontSize.md};
  line-height: ${({ theme }) => theme.lineHeight.snug};
`;

const DialogActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.space[7]};
  margin-top: ${({ theme }) => theme.space[10]};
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

const StyledButton = styled.button`
  ${controlBase}
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.color.controlHover};
  }
`;

const StyledPrimaryButton = styled(StyledButton)`
  border-color: ${({ theme }) => theme.color.successBorder};
  background: ${({ theme }) => theme.color.successBg};

  &:hover {
    background: ${({ theme }) => theme.color.primaryHoverBg};
    border-color: ${({ theme }) => theme.color.successBorder};
  }
`;

type Props = {
  titleId: string;
  title: string;
  children: React.ReactNode;
  onSwap: () => void;
  onDeactivateOther: () => void;
  onCancel: () => void;
  otherChannelUserIndex: number;
};

export default function ConflictDialog({
  titleId,
  title,
  children,
  onSwap,
  onDeactivateOther,
  onCancel,
  otherChannelUserIndex,
}: Props) {
  return (
    <DialogBackdrop role="presentation" onClick={onCancel}>
      <DialogPanel
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id={titleId}>{title}</h3>
        {children}
        <DialogActions>
          <StyledPrimaryButton type="button" onClick={() => void onSwap()}>
            Tauschen
          </StyledPrimaryButton>
          <StyledButton type="button" onClick={() => void onDeactivateOther()}>
            Kanal {otherChannelUserIndex} deaktivieren
          </StyledButton>
          <StyledButton type="button" onClick={onCancel}>
            Abbrechen
          </StyledButton>
        </DialogActions>
      </DialogPanel>
    </DialogBackdrop>
  );
}

export { DialogBody };
