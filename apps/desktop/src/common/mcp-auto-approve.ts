/**
 * Which commands AI tools may run without asking, when the user turns that on. This is an
 * allowlist of tools that only read, not a list of dangerous ones: anything it does not
 * recognise, including a known tool with a flag that writes, still asks.
 */

/** Tools that only read, with flags that would make them write or run other programs. */
const READERS: Record<string, RegExp | null> = {
  ls: null, ll: null, cat: null, head: null, tail: null, less: null, more: null, wc: null, stat: null,
  file: null, du: null, df: null, free: null, uptime: null, uname: null, hostname: null, whoami: null, id: null,
  date: null, w: null, who: null, last: null, ps: null, pgrep: null, pstree: null, top: null, lsof: null,
  ss: null, netstat: null, ip: /\b(add|del|delete|set|flush|change|replace|link\s+set)\b/, ping: null,
  dig: null, nslookup: null, host: null, getent: null, env: /\S+=|\s\w*\//, printenv: null, echo: null,
  printf: null, pwd: null, which: null, whereis: null, type: null, realpath: null, readlink: null,
  basename: null, dirname: null, grep: null, egrep: null, fgrep: null, rg: null, cut: null, tr: null,
  uniq: null, column: null, jq: null, nl: null, diff: null, cmp: null, md5sum: null, sha256sum: null,
  sha1sum: null, lscpu: null, lsblk: null, lsmod: null, vmstat: null, iostat: null, nproc: null,
  timedatectl: /\bset/, hostnamectl: /\bset/, test: null, true: null, false: null,
  sort: /(^|\s)(-o|--output)\b/,
  find: /(^|\s)-(delete|exec|execdir|ok|okdir|fprint\w*|fls)\b/,
  awk: /\bsystem\b|getline|>\s*"|\|\s*"/,
  sed: /(^|\s)-\w*i|--in-place|(^|[^\\])\b[wWe]\s|\/[wWe]\b/,
  journalctl: /--(vacuum|rotate|flush|relinquish|setup-keys|sync)/,
  systemctl: /^(?!\s*(status|show|cat|list-\S+|is-active|is-enabled|is-failed|--version)\b)/,
  docker: /^(?!\s*(ps|logs|inspect|images|image\s+ls|stats\s+--no-stream|top|version|info|port|compose\s+(ps|logs|config|ls))\b)/,
  git: /^(?!\s*(status|log|diff|show|branch\s*$|branch\s+(-a|-r|-v|--list)|remote\s+-v|rev-parse|describe|blame|ls-files)\b)/,
  pm2: /^(?!\s*(ls|list|jlist|status|describe|show|logs\s.*--nostream|prettylist)\b)/,
  nginx: /^(?!\s*-[tTv]+\s*$)/,
  kubectl: /^(?!\s*(get|describe|logs|top|version|config\s+view)\b)/,
};

/** Shell syntax that can write, run code or hide what runs. */
const UNSAFE_SYNTAX = /`|\$\(|<\(|>\(|(^|[^0-9&])>|>>|&>|\beval\b|\bexec\b|\bsource\b|(^|\s)\.\s|\bsudo\b|\bsu\b|\bdoas\b|\bxargs\b|\bnohup\b|\btimeout\b|<<|\\\n/;

function segments(command: string): string[] | null {
  const parts = command.split(/\|\||&&|[|;\n]/).map((part) => part.trim());
  return parts.every(Boolean) ? parts : null;
}

/** True when every part of the command is a known tool that only reads. */
export function isReadOnlyCommand(command: string): boolean {
  if (!command.trim() || UNSAFE_SYNTAX.test(command.replace(/2>\s*\/dev\/null|2>&1/g, ''))) return false;
  const parts = segments(command);
  if (!parts) return false;
  return parts.every((part) => {
    const [tool, ...rest] = part.replace(/^(\w+=\S*\s+)+/, '').split(/\s+/);
    if (/^\w+=/.test(part) && !tool) return false;
    if (!(tool in READERS)) return false;
    const unsafe = READERS[tool];
    return !unsafe || !unsafe.test(rest.join(' '));
  });
}

export type AutoApproveMode = 'off' | 'read-only';

export interface AutoApproveState {
  mode: AutoApproveMode;
  /** Until when everything is approved without asking; null when that is off. */
  allUntil: number | null;
}

export type ApprovalKind =
  | { kind: 'command'; command: string; stdin: boolean }
  | { kind: 'action'; readOnly: boolean }
  | { kind: 'deploy' };

/** Why a request needs no answer from the user, or null when it does. */
export function autoApproval(state: AutoApproveState, request: ApprovalKind, now = Date.now()): string | null {
  if (state.allUntil !== null && now < state.allUntil) {
    const minutes = Math.max(1, Math.ceil((state.allUntil - now) / 60_000));
    return `Approved automatically: everything is approved for ${minutes} more min`;
  }
  if (state.mode !== 'read-only') return null;
  if (request.kind === 'command' && !request.stdin && isReadOnlyCommand(request.command)) {
    return 'Approved automatically: read-only command';
  }
  if (request.kind === 'action' && request.readOnly) return 'Approved automatically: read-only action';
  return null;
}
