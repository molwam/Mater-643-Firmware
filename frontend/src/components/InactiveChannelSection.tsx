import { useEffect, type Dispatch, type SetStateAction } from "react";
import styled from "styled-components";

import { backend } from "@/backend/bootstrap";
import { userIndex1 } from "@/labels";

const InactiveChannels = styled.div`
  margin-top: ${({ theme }) => theme.space[12]};
`;

const InactiveIntro = styled.p`
  font-size: ${({ theme }) => theme.fontSize.sm};
  color: ${({ theme }) => theme.color.textHint};
  margin: ${({ theme }) => theme.space.none} ${({ theme }) => theme.space.none}
    ${({ theme }) => theme.space[7]};
  line-height: ${({ theme }) => theme.lineHeight.tight};
`;

const InactiveAddButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: ${({ theme }) => theme.size.inactiveAdd};
  height: ${({ theme }) => theme.size.inactiveAdd};
  padding: ${({ theme }) => theme.space.none};
  margin: ${({ theme }) => theme.space.none};
  border: ${({ theme }) => theme.space.px} solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme }) => theme.color.surfaceMuted};
  color: ${({ theme }) => theme.color.textOnPrimaryArea};
  cursor: pointer;
  font: inherit;

  &:hover {
    background: ${({ theme }) => theme.color.inactiveHoverBg};
    border-color: ${({ theme }) => theme.color.inactiveHoverBorder};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.color.focusRing};
    outline-offset: 2px;
  }
`;

const InactiveAddIcon = styled.svg`
  width: ${({ theme }) => theme.size.inactiveIcon};
  height: ${({ theme }) => theme.size.inactiveIcon};
  display: block;
`;

type Props = {
  disabledSorted: { id: number }[];
  firstInactive: { id: number } | undefined;
  firstInactiveId: number | undefined;
  autoconfigStateKey: string;
  autoConfigPossible: boolean | null;
  setAutoConfigPossible: Dispatch<SetStateAction<boolean | null>>;
  onOpenInactiveSetup: (channelId: number) => void;
};

export default function InactiveChannelSection({
  disabledSorted,
  firstInactive,
  firstInactiveId,
  autoconfigStateKey,
  autoConfigPossible,
  setAutoConfigPossible,
  onOpenInactiveSetup,
}: Props) {
  useEffect(() => {
    if (firstInactiveId == null) {
      setAutoConfigPossible(null);
      return;
    }
    let cancelled = false;
    setAutoConfigPossible(null);
    void backend
      .getAutoConfigPossible(firstInactiveId)
      .then((r) => {
        if (!cancelled && r && typeof r === "object" && "possible" in r) {
          setAutoConfigPossible((r as { possible: boolean }).possible);
        }
      })
      .catch(() => {
        if (!cancelled) setAutoConfigPossible(false);
      });
    return () => {
      cancelled = true;
    };
  }, [firstInactiveId, autoconfigStateKey, setAutoConfigPossible]);

  if (firstInactive == null) return null;

  return (
    <InactiveChannels>
      <InactiveIntro>
        {autoConfigPossible === false ? (
          <>
            Für den inaktiven Kanal mit der niedrigsten Nummer gibt es derzeit keine gültige
            Konfiguration (gleiche Prüfung wie die automatische Ersteinrichtung). Prüfe Stecker,
            Impedanz und andere aktive Kanäle.
          </>
        ) : (
          <>
            Inaktive Kanäle steuern die Hardware nicht. Bearbeiten oder aktivieren kannst du immer
            nur den inaktiven Kanal mit der niedrigsten Nummer
            {autoConfigPossible === true ? (
              <>
                {" "}
                — über <strong>+</strong>.
              </>
            ) : (
              <> — prüfe Verfügbarkeit…</>
            )}
            {disabledSorted.length > 1 && (
              <>
                {" "}
                Weitere inaktive Kanäle werden erst sichtbar, wenn alle davor liegenden Kanäle aktiv
                sind.
              </>
            )}
          </>
        )}
      </InactiveIntro>
      {autoConfigPossible === true && (
        <InactiveAddButton
          type="button"
          onClick={() => onOpenInactiveSetup(firstInactive.id)}
          aria-label={`Inaktiven Kanal ${userIndex1(firstInactive.id)} bearbeiten`}
          title={`Kanal ${userIndex1(firstInactive.id)} bearbeiten`}
        >
          <InactiveAddIcon viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              d="M12 5v14M5 12h14"
            />
          </InactiveAddIcon>
        </InactiveAddButton>
      )}
    </InactiveChannels>
  );
}
