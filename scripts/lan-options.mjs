export class LanOptionError extends RangeError {}

export function validPort(value) {
  return Number.isInteger(value) && value >= 1 && value <= 65535;
}

export function lanOptions(env, fallback = '3000') {
  const rawPort = env.LAN_PORT ?? fallback;
  const port = /^\d{1,5}$/.test(rawPort) ? Number(rawPort) : NaN;
  const hostname = env.LAN_HOST ?? '0.0.0.0';
  if (!validPort(port)) throw new LanOptionError('LAN_PORT must be an integer from 1 to 65535.');
  if (hostname !== '127.0.0.1' && hostname !== '0.0.0.0') {
    throw new LanOptionError('LAN_HOST must be 127.0.0.1 or 0.0.0.0.');
  }
  return { port, hostname };
}
