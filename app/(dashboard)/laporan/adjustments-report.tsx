import { Badge, Icon, Item, Stats, Table } from '../../../components/ui';
import { formatRupiah } from '../../../lib/format';
import {
  ORDER_STATUS_LABEL,
  PAYMENT_METHOD_META,
  formatDateWib,
  formatTimeWib,
  type AdjustmentDiscount,
  type AdjustmentsReport,
} from './data';

const STATUS_TONE: Record<AdjustmentDiscount['order_status'], 'green' | 'blue' | 'gray' | 'amber'> = {
  paid: 'green',
  open: 'blue',
  void: 'gray',
  refunded: 'amber',
};

function DateTime({ iso }: { iso: string }) {
  return (
    <div>
      <p className="font-semibold">{formatTimeWib(iso)}</p>
      <p className="text-[11px] text-slate-500">{formatDateWib(iso)}</p>
    </div>
  );
}

function ScrollHint({ text }: { text: string }) {
  return <p className="px-3 pt-2 text-[11px] text-slate-500 lg:hidden">{text}</p>;
}

export default function AdjustmentsReportView({ report, from, to, onFromChange, onToChange }: {
  report: AdjustmentsReport;
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
}) {
  const { voids, discounts, refunds, totals } = report;
  const totalAdjustment = totals.void_amount + totals.discount_amount + totals.refund_amount;

  return (
    <div className="flex flex-col gap-3">
      <section className="card flex flex-wrap items-end justify-between gap-2 p-3">
        <div>
          <h2 className="font-bold">Void, Diskon &amp; Refund</h2>
          <p className="text-[11px] text-slate-500">Setiap pembatalan, potongan harga, dan pengembalian dana tercatat atas persetujuan owner.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <label htmlFor="adjustment-from" className="text-xs font-semibold text-slate-600">Dari</label>
          <input id="adjustment-from" type="date" value={from} onChange={(e) => onFromChange(e.target.value)} className="input w-36" />
          <label htmlFor="adjustment-to" className="text-xs font-semibold text-slate-600">Sampai</label>
          <input id="adjustment-to" type="date" value={to} onChange={(e) => onToChange(e.target.value)} className="input w-36" />
        </div>
      </section>

      <Stats items={[
        { label: 'Item Void', value: formatRupiah(totals.void_amount), icon: 'block', note: `${totals.void_count} item dibatalkan` },
        { label: 'Diskon', value: formatRupiah(totals.discount_amount), icon: 'sell', note: `${totals.discount_count} order berdiskon` },
        { label: 'Refund', value: formatRupiah(totals.refund_amount), icon: 'currency_exchange', note: `${totals.refund_count} order direfund` },
        { label: 'Total Penyesuaian', value: formatRupiah(totalAdjustment), icon: 'receipt_long', note: 'Void + diskon + refund' },
      ]} />

      <section className="card overflow-hidden" aria-labelledby="voids-title">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3">
          <div>
            <h3 id="voids-title" className="font-bold">Void Item</h3>
            <p className="text-[11px] text-slate-500">Item yang dibatalkan sebelum order selesai, menurut waktu void.</p>
          </div>
          <span className="text-[11px] text-slate-500">{voids.length} catatan</span>
        </div>
        {voids.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">Tidak ada item yang di-void pada rentang tanggal ini.</p>
        ) : (
          <>
            <ScrollHint text="Geser tabel ke samping untuk melihat alasan, persetujuan, dan nominal." />
            <Table
              head={['Waktu', 'Struk', 'Item', 'Alasan', 'Kasir', 'Disetujui', 'Nominal']}
              rows={voids.map((v) => [
                <DateTime key="waktu" iso={v.voided_at} />,
                <Item key="struk" name={v.receipt_no} sub={v.outlet_name} />,
                <div key="item">
                  <p className="font-semibold">{v.name}</p>
                  <p className="text-[11px] text-slate-500">{v.qty} × {formatRupiah(v.price)}</p>
                </div>,
                <span key="alasan" className="block max-w-xs whitespace-normal">{v.reason}</span>,
                v.cashier_name,
                v.voided_by_name,
                <span key="nominal" className="font-semibold tabular-nums text-red-600">−{formatRupiah(v.amount)}</span>,
              ])}
            />
          </>
        )}
      </section>

      <section className="card overflow-hidden" aria-labelledby="discounts-title">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3">
          <div>
            <h3 id="discounts-title" className="font-bold">Diskon Order</h3>
            <p className="text-[11px] text-slate-500">Order dengan potongan harga, menurut waktu order dibuat.</p>
          </div>
          <span className="text-[11px] text-slate-500">{discounts.length} catatan</span>
        </div>
        {discounts.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">Tidak ada order berdiskon pada rentang tanggal ini.</p>
        ) : (
          <>
            <ScrollHint text="Geser tabel ke samping untuk melihat persetujuan dan nominal diskon." />
            <Table
              head={['Waktu', 'Struk', 'Status Order', 'Kasir', 'Disetujui', 'Diskon']}
              rows={discounts.map((d) => [
                <DateTime key="waktu" iso={d.created_at} />,
                <Item key="struk" name={d.receipt_no} sub={d.outlet_name} />,
                <Badge key="status" tone={STATUS_TONE[d.order_status]}>{ORDER_STATUS_LABEL[d.order_status]}</Badge>,
                d.cashier_name,
                d.approved_by_name ?? <span key="approver" className="text-slate-400">—</span>,
                <span key="diskon" className="font-semibold tabular-nums text-amber-600">−{formatRupiah(d.discount)}</span>,
              ])}
            />
          </>
        )}
      </section>

      <section className="card overflow-hidden" aria-labelledby="refunds-title">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3">
          <div>
            <h3 id="refunds-title" className="font-bold">Refund Order Lunas</h3>
            <p className="text-[11px] text-slate-500">Pengembalian dana order lunas, menurut waktu refund.</p>
          </div>
          <span className="text-[11px] text-slate-500">{refunds.length} catatan</span>
        </div>
        {refunds.length === 0 ? (
          <p className="p-4 text-xs text-slate-500">Tidak ada refund pada rentang tanggal ini.</p>
        ) : (
          <>
            <ScrollHint text="Geser tabel ke samping untuk melihat metode, alasan, dan persetujuan refund." />
            <Table
              head={['Waktu', 'Struk', 'Metode', 'Stok', 'Alasan', 'Kasir', 'Disetujui', 'Nominal']}
              rows={refunds.map((r) => {
                const meta = PAYMENT_METHOD_META[r.method];
                return [
                  <DateTime key="waktu" iso={r.created_at} />,
                  <Item key="struk" name={r.receipt_no} sub={r.outlet_name} />,
                  <span key="metode" className="flex items-center gap-1.5">
                    <Icon name={meta.icon} className="text-primary" />{meta.label}
                  </span>,
                  r.stock === 'return'
                    ? <Badge key="stok" tone="green">Dikembalikan</Badge>
                    : <Badge key="stok" tone="gray">Tidak kembali</Badge>,
                  <span key="alasan" className="block max-w-xs whitespace-normal">{r.reason}</span>,
                  r.employee_name,
                  r.approved_by_name,
                  <span key="nominal" className="font-semibold tabular-nums text-red-600">−{formatRupiah(r.amount)}</span>,
                ];
              })}
            />
          </>
        )}
      </section>

      <p className="text-[11px] text-slate-500">
        Void, diskon, dan refund wajib disetujui karyawan owner yang aktif. Order yang direfund tetap dihitung pada
        penjualan tanggal pembayarannya, sedangkan refund dikurangkan pada tanggal refund. Refund tunai wajib memakai
        shift berjalan dan mengurangi kas seharusnya shift tersebut.
      </p>
    </div>
  );
}
