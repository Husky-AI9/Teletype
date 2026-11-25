// The ONE outbound dialer (structure.md). Every outbound call in Teletype goes
// through placeCall, so this is the single chokepoint for never-911.md rule 3:
// it refuses emergency numbers itself, even if the guard was bypassed upstream
// (emergency-guard Req 1.3).
//
// No Twilio SDK yet: the transport that actually places the call is injected.

import { createGuard, EmergencyNumberError, type GuardConfig, type GuardLog } from '../guard/index.js';

/** A request to place one outbound call. */
export interface CallRequest {
  /** Number to dial, in any formatting. */
  to: string;
  /** Who asked for the call (for metadata-only logging). */
  userId: string;
}

/** Places the call. The Twilio-backed transport comes in a later spec. */
export interface CallTransport {
  placeCall(to: string): Promise<{ callId: string }>;
}

export interface DialerDeps {
  transport: CallTransport;
  /** Receives metadata-only guard events. */
  log: GuardLog;
  /** Extra emergency numbers. Defaults always apply. */
  config?: GuardConfig;
  now?: () => Date;
}

/**
 * Place an outbound call. Throws EmergencyNumberError synchronously, before the
 * transport is touched, when `to` is an emergency number or cannot be checked.
 *
 * The guard is built here, from server/guard, rather than injected, so no caller
 * can pass in a guard that allows an emergency number.
 */
export function placeCall(request: CallRequest, deps: DialerDeps): Promise<{ callId: string }> {
  const guard = createGuard({ config: deps.config, log: deps.log, now: deps.now });
  if (guard.checkDialTarget(request)) {
    throw new EmergencyNumberError();
  }
  return deps.transport.placeCall(request.to);
}
