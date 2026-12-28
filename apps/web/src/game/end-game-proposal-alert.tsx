import { useEffect, useState } from "react";
import Agreement01Icon from "@hugeicons/core-free-icons/Agreement01Icon";
import Bug01Icon from "@hugeicons/core-free-icons/Bug01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useGameWebSocket } from "#/realtime/game-websocket-provider";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert";
import { AnimatedNumber } from "#/components/ui/animated-number";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { P } from "#/components/typography";
import { m } from "#/paraglide/messages.js";

export function EndGameProposalAlert() {
  const { state, voteEndGame } = useGameWebSocket(({ room, playerId, isSpectating }) => ({
    room,
    playerId,
    isSpectating,
  }));
  const proposal = state.room?.endProposal;
  const [isVoting, setIsVoting] = useState(false);
  const [expiredProposalId, setExpiredProposalId] = useState<string | null>(null);

  useEffect(() => {
    if (!proposal) {
      return;
    }
    const delay = Math.max(0, new Date(proposal.expiresAt).getTime() - Date.now());
    const timeout = window.setTimeout(() => setExpiredProposalId(proposal.id), delay);
    return () => window.clearTimeout(timeout);
  }, [proposal]);

  if (state.isSpectating || !proposal || proposal.id === expiredProposalId) {
    return null;
  }

  const proposer = state.room?.players.find(
    (player) => player.playerId === proposal.proposerPlayerId,
  );
  const hasAgreed = proposal.agreedPlayerIds.includes(state.playerId);
  const isTechnicalAbort = proposal.kind === "technical_abort";
  const proposalId = proposal.id;

  function vote(approve: boolean) {
    setIsVoting(true);
    void Promise.resolve()
      .then(() => voteEndGame(proposalId, approve))
      .catch(() => {
        // The shared WebSocket error handler presents the server's reason.
      })
      .finally(() => setIsVoting(false));
  }

  return (
    <Alert variant="notice">
      <HugeiconsIcon className="self-start" icon={isTechnicalAbort ? Bug01Icon : Agreement01Icon} />
      <AlertTitle>
        {isTechnicalAbort ? m.technical_abort_requested() : m.end_by_agreement()}
      </AlertTitle>
      <AlertDescription className="min-w-0 max-tablet:col-span-full">
        <div className="flex items-center gap-3 max-tablet:flex-col max-tablet:items-stretch max-tablet:gap-2 short:flex-row short:items-center">
          <div className="min-w-0 flex-1">
            <P className="leading-body wrap-anywhere max-tablet:text-small short:text-xs/body">
              {proposer?.name ?? m.a_player()}{" "}
              {isTechnicalAbort ? m.reported_game_problem() : m.would_end_without_winner()}.
            </P>
            {proposal.description ? (
              <P
                className="truncate leading-body max-tablet:text-small short:text-xs/body"
                title={proposal.description}
              >
                “{proposal.description}”
              </P>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2.5 max-tablet:justify-center max-tablet:gap-1.5 short:max-w-[56%]">
            <Badge variant="secondary">
              <span>
                <AnimatedNumber value={proposal.agreedPlayerIds.length} />/
                <AnimatedNumber value={proposal.eligiblePlayerIds.length} /> {m.agreed()}
              </span>
            </Badge>
            {hasAgreed ? (
              <Badge variant="secondary">{m.waiting_for_others()}</Badge>
            ) : (
              <>
                <Button
                  type="button"
                  size="compact"
                  variant="secondary"
                  disabled={isVoting}
                  onClick={() => vote(false)}
                >
                  {m.keep_playing()}
                </Button>
                <Button type="button" size="compact" disabled={isVoting} onClick={() => vote(true)}>
                  {isTechnicalAbort ? m.abort_game() : m.end_game()}
                </Button>
              </>
            )}
          </div>
        </div>
      </AlertDescription>
    </Alert>
  );
}
