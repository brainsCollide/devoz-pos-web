import { Badge, Icon, Item, PageHeader, Stats, Table } from '../../../components/ui';
import { formatRupiah } from '../../../lib/format';
import type { ReviewFlag, ReviewList, ReviewOrder, ReviewPayment } from '../../../lib/reviews';

const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

const STATUS_META: Record<ReviewOrder['status'], { label: string; tone: 'green' | 'blue' | 'gray' | 'amber' }> = {
  open: { label: 'Berjalan', tone: 'blue' },
  paid: { label: 'Lunas', tone: 'green' },
  void: { label: 'Batal', tone: 'gray' },
  refunded: { label: 'Refund', tone: 'amber' },
};

const METHOD_LABEL: Record<ReviewPayment['method'], string> = {
  cash: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer Bank',
};

function Waktu({ iso }: { iso: string }) {
  const date = new Date(iso);
  return (
    <div>
      <p className="font-semibold">{timeFmt.format(date)}</p>
      <p className="text-[11px] text-slate-500">{dateFmt.format(date)}</p>
    </div>
  );
}

function FlagNotes({ flags }: { flags: ReviewFlag[] }) {
  return (
    <ul className="flex max-w-sm flex-col gap-1 whitespace-normal">
      {flags.map((flag, i) => (
        <li key={`${flag.code}-${i}`} className="flex flex-wrap items-center gap-1.5">
          <Badge tone="amber">{flag.code === 'harga_beda' ? 'Harga beda' : flag.code === 'varian_tidak_valid' ? 'Varian' : flag.code}</Badge>
          <span className="text-[11px] text-slate-600">{flag.message}</span>
        </li>
      ))}
    </ul>
  );
}

export default function ReviewsView({ data, error }: { data: ReviewList | null; error: string | null }) {
  if (error) {
    return (
      <>
        <PageHeader title="Perlu Ditinjau" desc="Pembayaran dan order yang perlu diperiksa owner." />
        <div role="alert" className="card mt-4 flex items-start gap-2 p-4 text-xs leading-relaxed text-red-700">
          <Icon name="error" className="mt-px shrink-0 text-red-600" />
          <div>
            <p className="font-semibold">Gagal memuat daftar tinjauan</p>
            <p>{error}</p>
          </div>
        </div>
      </>
    );
  }
  if (!data) return null;

  const { payments, orders } = data;
  const paymentTotal = payments.reduce((sum, p) => sum + p.amount, 0);
  const orderTotal = orders.reduce((sum, o) => sum + o.total, 0);

  return (
    <>
      <PageHeader
        title="Perlu Ditinjau"
        desc="Pembayaran yang sudah diterima tetapi tertahan, serta order dengan harga atau varian yang menyimpang."
      />

      <Stats
        items={[
          { label: 'Pembayaran Ditinjau', value: String(payments.length), icon: 'payments', note: 'Sudah diterima, belum diterapkan' },
          { label: 'Nilai Pembayaran', value: formatRupiah(paymentTotal), icon: 'account_balance_wallet', note: 'Belum masuk laporan' },
          { label: 'Order Bertanda', value: String(orders.length), icon: 'flag', note: 'Harga atau varian menyimpang' },
          { label: 'Nilai Order', value: formatRupiah(orderTotal), icon: 'receipt_long', note: 'Tetap tercatat di transaksi' },
        ]}
      />

      <div className="flex flex-col gap-3">
        <section className="card overflow-hidden" aria-labelledby="review-payments-title">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3">
            <div>
              <h2 id="review-payments-title" className="font-bold">Pembayaran Perlu Ditinjau</h2>
              <p className="text-[11px] text-slate-500">
                Uang sudah diterima kasir, tetapi order sudah lunas/batal/refund atau shift sudah ditutup. Pembayaran ini
                tidak dihitung ke status order maupun laporan sampai diperiksa.
              </p>
            </div>
            <span className="text-[11px] text-slate-500">{payments.length} catatan</span>
          </div>
          {payments.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">Tidak ada pembayaran yang perlu ditinjau.</p>
          ) : (
            <>
              <p className="px-3 pt-2 text-[11px] text-slate-500 lg:hidden">
                Geser tabel ke samping untuk melihat petugas dan alasan.
              </p>
              <Table
                head={['Waktu', 'Struk', 'Outlet', 'Metode', 'Nominal', 'Petugas', 'Alasan']}
                rows={payments.map((p) => [
                  <Waktu key="waktu" iso={p.paid_at} />,
                  <Item key="struk" name={p.receipt_no} sub={p.device_name ?? 'Perangkat'} />,
                  p.outlet_name,
                  METHOD_LABEL[p.method],
                  <span key="nominal" className="font-semibold tabular-nums">{formatRupiah(p.amount)}</span>,
                  p.employee_name ?? <span key="petugas" className="text-slate-400">—</span>,
                  <span key="alasan" className="block max-w-xs whitespace-normal">{p.review_reason}</span>,
                ])}
              />
            </>
          )}
        </section>

        <section className="card overflow-hidden" aria-labelledby="review-orders-title">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3">
            <div>
              <h2 id="review-orders-title" className="font-bold">Order Bertanda</h2>
              <p className="text-[11px] text-slate-500">
                Order tetap diterima dan dihitung, tetapi harga berbeda dari menu atau pilihan varian melanggar batas
                min/maks.
              </p>
            </div>
            <span className="text-[11px] text-slate-500">{orders.length} catatan</span>
          </div>
          {orders.length === 0 ? (
            <p className="p-4 text-xs text-slate-500">Tidak ada order yang ditandai.</p>
          ) : (
            <>
              <p className="px-3 pt-2 text-[11px] text-slate-500 lg:hidden">
                Geser tabel ke samping untuk melihat status dan catatan.
              </p>
              <Table
                head={['Waktu', 'Struk', 'Outlet', 'Status', 'Total', 'Kasir', 'Catatan']}
                rows={orders.map((o) => [
                  <Waktu key="waktu" iso={o.created_at} />,
                  <Item key="struk" name={o.receipt_no} sub={`${o.item_count} item · ${o.device_name ?? 'Perangkat'}`} />,
                  o.outlet_name,
                  <Badge key="status" tone={STATUS_META[o.status].tone}>{STATUS_META[o.status].label}</Badge>,
                  <span key="total" className="font-semibold tabular-nums">{formatRupiah(o.total)}</span>,
                  o.cashier_name,
                  <FlagNotes key="catatan" flags={o.review_flags} />,
                ])}
              />
            </>
          )}
        </section>
      </div>

      <p className="text-[11px] text-slate-500">
        Daftar ini menampilkan maksimal 50 catatan terbaru. Pembayaran yang perlu ditinjau tidak mengubah status order,
        kas shift, atau laporan penjualan.
      </p>
    </>
  );
}
