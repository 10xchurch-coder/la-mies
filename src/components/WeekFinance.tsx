// Finanzas de la semana en el informe semanal: lo que entró y salió por categoría, y los saldos al cierre.
// Solo lo ven quienes tienen acceso a finanzas (la base igual no le da los números a nadie más).
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Card, SectionTitle } from '@/components/ui';
import { finAccountBalances, finBalances, finByCategory } from '@/lib/api';
import { fmtMoney } from '@/lib/format';
import { colors } from '@/theme';
import { tx } from '@/lib/i18n';
import type { FinAccountBalance, FinBalance, FinByCategory } from '@/types';

export type WeekFin = { cats: FinByCategory[]; funds: FinBalance[]; accounts: FinAccountBalance[] };

export async function loadWeekFinance(from: string, to: string): Promise<WeekFin> {
  const [cats, funds, accounts] = await Promise.all([finByCategory(from, to), finBalances(from, to), finAccountBalances(to)]);
  return { cats, funds, accounts };
}

const currencyOf = (w: WeekFin, fund: string) => w.funds.find((f) => f.fund === fund)?.currency ?? 'ARS';

/** Suma por moneda: "$ 120.000 · US$ 300". */
function totals(w: WeekFin, dir: 'in' | 'out'): string {
  const by: Record<string, number> = {};
  w.cats.filter((c) => c.direction === dir).forEach((c) => { const k = currencyOf(w, c.fund); by[k] = (by[k] ?? 0) + c.total; });
  const parts = Object.entries(by).map(([k, v]) => fmtMoney(v, k));
  return parts.length ? parts.join(' · ') : fmtMoney(0);
}

/** Texto para compartir por WhatsApp o email. */
export function weekFinanceText(w: WeekFin): string {
  const list = (dir: 'in' | 'out') => w.cats.filter((c) => c.direction === dir).sort((a, b) => b.total - a.total)
    .map((c) => `${c.category}${w.funds.length > 1 ? ` (${c.fund})` : ''}: ${fmtMoney(c.total, currencyOf(w, c.fund))}`).join('\n');
  return tx('\n\nFINANZAS\nEntró: {in}\n{inList}\n\nSalió: {out}\n{outList}\n\nSALDOS\n{funds}', {
    in: totals(w, 'in'), inList: list('in') || tx('Nada'), out: totals(w, 'out'), outList: list('out') || tx('Nada'),
    funds: w.funds.map((f) => `${f.fund}: ${fmtMoney(f.closing, f.currency)}`).join('\n')
      + (w.accounts.length ? `\n\n${w.accounts.map((a) => `${a.account} (${a.fund}): ${fmtMoney(a.balance, a.currency)}`).join('\n')}` : ''),
  });
}

function Line({ left, sub, right, color, bold, first }: { left: string; sub?: string; right: string; color?: string; bold?: boolean; first?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border, gap: 10 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: bold ? '800' : '600', color: colors.text }}>{left}</Text>
        {sub ? <Text style={{ fontSize: 12, color: colors.muted }}>{sub}</Text> : null}
      </View>
      <Text style={{ fontSize: 15, fontWeight: '800', color: color ?? colors.text }}>{right}</Text>
    </View>
  );
}

export function WeekFinance({ w }: { w: WeekFin }) {
  const many = w.funds.length > 1;
  const part = (dir: 'in' | 'out') => {
    const rows = w.cats.filter((c) => c.direction === dir).sort((a, b) => b.total - a.total);
    const color = dir === 'in' ? colors.greenText : colors.red;
    return (
      <Card style={{ padding: 0 }}>
        {rows.length ? rows.map((c, i) => (
          <Line key={`${c.category}-${c.fund}`} first={i === 0} left={c.category}
            sub={`${many ? `${c.fund} · ` : ''}${c.entries === 1 ? tx('1 movimiento') : tx('{n} movimientos', { n: c.entries })}`}
            right={fmtMoney(c.total, currencyOf(w, c.fund))} color={color} />
        )) : <Line first left={tx('Nada esta semana')} right="" />}
        <View style={{ backgroundColor: colors.bgSoft }}>
          <Line left={dir === 'in' ? tx('Total que entró') : tx('Total que salió')} right={totals(w, dir)} color={color} bold />
        </View>
      </Card>
    );
  };
  return (
    <>
      <SectionTitle>{tx('Finanzas: lo que entró')}</SectionTitle>
      {part('in')}
      <SectionTitle>{tx('Finanzas: lo que salió')}</SectionTitle>
      {part('out')}
      <SectionTitle>{tx('Saldos al cierre de la semana')}</SectionTitle>
      <Card style={{ padding: 0 }}>
        {w.funds.map((f, i) => (
          <Line key={f.fund_id} first={i === 0} left={f.fund} bold
            sub={tx('Empezó la semana con {a} · entró {b} · salió {c}', { a: fmtMoney(f.opening, f.currency), b: fmtMoney(f.income + f.transfers_in, f.currency), c: fmtMoney(f.expense + f.transfers_out, f.currency) })}
            right={fmtMoney(f.closing, f.currency)} color={f.closing < 0 ? colors.red : colors.text} />
        ))}
      </Card>
      {w.accounts.length ? (
        <>
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted }}>{tx('Dónde está la plata')}</Text>
          <Card style={{ padding: 0 }}>
            {w.accounts.map((a, i) => (
              <Line key={`${a.account_id}-${a.fund_id}`} first={i === 0} left={a.account} sub={many ? a.fund : undefined} right={fmtMoney(a.balance, a.currency)} />
            ))}
          </Card>
        </>
      ) : null}
    </>
  );
}
