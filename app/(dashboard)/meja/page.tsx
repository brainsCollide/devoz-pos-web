import { Badge, Chips, Icon, PageHeader, Stats, type Tone } from '../../../components/ui';

type Status = 'Terisi' | 'Kosong' | 'Reservasi';
const TONE: Record<Status, Tone> = { Terisi: 'red', Kosong: 'green', Reservasi: 'amber' };
const ACTIONS: Record<Status, string[]> = { Terisi: ['Detail', 'Bayar'], Kosong: ['Buka Meja'], Reservasi: ['Check-in'] };
const TABLES: [string, string, Status, string][] = [
  ['Meja 01', 'Indoor AC • 4 kursi', 'Terisi', '45 menit • Rp 320.000'],
  ['Meja 02', 'Indoor AC • 2 kursi', 'Kosong', 'Bersih, siap digunakan'],
  ['Meja 03', 'Indoor AC • 6 kursi', 'Reservasi', 'Bpk. Budi (VIP) • 19:30'],
  ['Meja 04', 'Outdoor Terrace • 4 kursi', 'Terisi', '15 menit • Rp 145.000'],
  ['Meja 05', 'Outdoor Terrace • 2 kursi', 'Kosong', 'Bersih, siap digunakan'],
  ['VIP 01', 'VIP Room • 10 kursi', 'Terisi', '1 jam 20 menit • Rp 1.850.000'],
  ['VIP 02', 'VIP Room • 8 kursi', 'Kosong', 'Bersih, siap digunakan'],
  ['Meja 08', 'Indoor AC • 4 kursi', 'Kosong', 'Bersih, siap digunakan'],
];

export default function Page() {
  return (
    <>
      <PageHeader title="Meja & Area" desc="Denah, status meja, dan kapasitas tamu.">
        <button className="btn-outline"><Icon name="edit_note" />Kelola Area</button>
        <button className="btn-primary"><Icon name="add" />Tambah Meja</button>
      </PageHeader>
      <Stats items={[
        { label: 'Total Meja', value: '24', icon: 'table_restaurant' },
        { label: 'Meja Terisi', value: '16', icon: 'event_busy' },
        { label: 'Meja Kosong', value: '8', icon: 'event_available' },
        { label: 'Kapasitas Terpakai', value: '78%', icon: 'group' },
      ]} />
      <Chips items={['Semua Area (24)', 'Indoor AC (10)', 'Outdoor Terrace (8)', 'VIP Room (6)']} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {TABLES.map(([name, area, status, info]) => (
          <div key={name} className="card p-3">
            <div className="flex items-center justify-between">
              <p className="font-bold">{name}</p>
              <Badge tone={TONE[status]}>{status}</Badge>
            </div>
            <p className="text-[11px] text-slate-500">{area}</p>
            <p className="my-2 text-xs">{info}</p>
            <div className="flex gap-1.5">
              {ACTIONS[status].map((a, i) => <button key={a} className={`flex-1 ${i === ACTIONS[status].length - 1 ? 'btn-primary' : 'btn-outline'}`}>{a}</button>)}
              {status === 'Kosong' && <button className="btn-outline">Reservasi</button>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
