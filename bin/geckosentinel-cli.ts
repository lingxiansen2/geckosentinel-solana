import fs from 'node:fs';
import path from 'node:path';
import {
  runDueDiligenceAgent,
  runPoolScoutAgent,
  runPreTradeGuardAgent,
  runVerifyEvidenceTool,
} from '../src/lib/agent/engine';

function loadEnvFileIfNeeded() {
  if (process.env.COINGECKO_API_KEY) return;
  for (const fname of ['.env.local', '.env']) {
    const p = path.resolve(process.cwd(), fname);
    if (!fs.existsSync(p)) continue;
    const text = fs.readFileSync(p, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const key = m[1];
      const val = m[2].replace(/^["']|["']$/g, '').trim();
      if (!process.env[key] && val) {
        process.env[key] = val;
      }
    }
  }
}

function getFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

async function main() {
  loadEnvFileIfNeeded();
  const args = process.argv.slice(2);
  const cmd = args[0] || 'help';
  const asJson = args.includes('--json');

  if (cmd === 'dd') {
    const target = args[1] || 'JUP';
    const report = await runDueDiligenceAgent(target);
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(report.markdownMemo);
    }
    return;
  }

  if (cmd === 'scout') {
    const mode = (getFlag(args, '--mode') || 'mixed') as 'mixed' | 'new' | 'trending';
    const limit = Number(getFlag(args, '--limit') || 8);
    const report = await runPoolScoutAgent({ mode, limit });
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(report.telegramBrief);
    }
    return;
  }

  if (cmd === 'guard') {
    const target = args[1] || 'JUP';
    const amountUsd = Number(getFlag(args, '--usd') || 1000);
    const maxDeviationBps = Number(getFlag(args, '--max-dev-bps') || 150);
    const intentText = getFlag(args, '--intent');
    const report = await runPreTradeGuardAgent({
      query: target,
      amountUsd,
      intentText,
      policy: { maxDeviationBps },
    });
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(JSON.stringify(report.policyReceiptJson, null, 2));
    }
    return;
  }

  if (cmd === 'verify') {
    const mint = args[1] || 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
    const res = await runVerifyEvidenceTool(mint);
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  console.log(
    [
      'GeckoSentinel CLI — Grounded Solana Risk & Due-Diligence Agent',
      'Usage:',
      '  geckosentinel dd <token_or_mint> [--json]',
      '  geckosentinel scout [--mode mixed|new|trending] [--limit 8] [--json]',
      '  geckosentinel guard <token_or_mint> [--usd 1000] [--max-dev-bps 150] [--intent "<instruction>"] [--json]',
      '  geckosentinel verify <mint_or_symbol>',
    ].join('\n')
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
