// Services read time only through this interface, so tests can pin "now" (D5).
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};
