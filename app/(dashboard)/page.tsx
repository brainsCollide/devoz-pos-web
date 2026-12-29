import Link from 'next/link';
import { Badge, Icon, PageHeader, Stats, Table } from '../../components/ui';

const SALES = [['09:00', 35], ['10:00', 50], ['11:00', 70], ['12:00', 100], ['13:00', 65], ['14:00', 55], ['15:00', 80]] as const;
const LOW = [['Arabica Beans 500g', 3], ['Almond Milk 1L', 5], ['Matcha Powder 250g', 2]] as const;
const TRX = [
  ['#TRX-9482', '12:42', 'Siti Rahma', '3', 'Rp 145.000', 'QRIS'],
  ['#TRX-9481', '12:35', 'Budi Santoso', '1', 'Rp 35.000', 'Kartu'],
  ['#TRX-9480', '12:20', 'Tamu', '4', 'Rp 210.000', 'Tunai'],
  ['#TRX-9479', '12:15', 'Jessica Wijaya', '2', 'Rp 85.000', 'QRIS'],
];

export default function Page() {
  return (
    <>
      <PageHeader title="Ringkasan" desc="Performa outlet hari ini.">
        <button className="btn-outline"><Icon name="download" />Export Laporan</button>
      </PageHeader>
      <Stats items={[
        { label: 'Total Penjualan', value: 'Rp 14.850.000', icon: 'payments', note: '+12,4% dari kemarin' },
        { label: 'Transaksi', value: '128', icon: 'receipt_long', note: '+5,8% dari minggu lalu' },
        { label: 'Rata-rata Struk', value: 'Rp 115.859', icon: 'query_stats', note: 'Stabil' },
        { label: 'Produk Terjual', value: '342 pcs', icon: 'inventory_2', note: '+18,2%' },
      ]} />
      <div className="grid gap-3 lg:grid-cols-3">
        <section className="card p-3 lg:col-span-2">
          <h2 className="font-bold">Tren Penjualan per Jam</h2>
          <div className="mt-3 flex h-36 items-end gap-2">
            {SALES.map(([time, h]) => (
              <div key={time} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div className={`w-full rounded-t ${h === 100 ? 'bg-primary' : 'bg-primary/30'}`} style={{ height: `${h}%` }} />
                <span className="text-[11px] text-slate-500">{time}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">Puncak pukul 12:00 dengan Rp 3.200.000.</p>
        </section>
        <section className="card p-3">
          <h2 className="font-bold">Stok Menipis</h2>
          <ul className="mt-2 divide-y divide-slate-100">
            {LOW.map(([name, left]) => (
              <li key={name} className="flex items-center justify-between py-2">
                <div><p className="font-semibold">{name}</p><p className="text-[11px] text-red-600">Sisa {left} unit</p></div>
                <button className="btn-outline">Restock</button>
              </li>
            ))}
          </ul>
          <Link href="/inventori" className="text-xs font-semibold text-primary">Kelola inventori →</Link>
        </section>
      </div>
      <section className="card overflow-hidden">
        <h2 className="p-3 font-bold">Transaksi Terbaru</h2>
        <Table head={['Order ID', 'Waktu', 'Pelanggan', 'Item', 'Total', 'Bayar', 'Status']}
          rows={TRX.map((t) => [...t, <Badge key="s" tone="green">Sukses</Badge>])} />
      </section>
    </>
  );
}
