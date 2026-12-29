import { Actions, Badge, Chips, Icon, Item, PageHeader, Pagination, Stats, Table } from '../../../components/ui';

const STAFF = [
  ['Siti Rahmawati', 'EMP-001', 'Kasir Senior', 'Pagi (08:00 - 16:00)'],
  ['Ahmad Hidayat', 'EMP-002', 'Kepala Dapur', 'Pagi (08:00 - 16:00)'],
  ['Budi Santoso', 'EMP-003', 'Pramusaji', 'Siang (15:00 - 23:00)'],
  ['Dewi Lestari', 'EMP-004', 'Store Manager', 'Full Time (09:00 - 18:00)'],
];
const SHIFTS = [['Shift Pagi', '08:00 - 16:00 WIB', '10 staff'], ['Shift Siang', '15:00 - 23:00 WIB', '8 staff']];
const ROLES = [['Store Manager', 'Akses penuh POS & laporan', '2 orang'], ['Kasir', 'Laci kas, void item, diskon', '12 orang'], ['Dapur / Bar', 'Kitchen Display System', '10 orang']];

function List({ title, rows, action }: { title: string; rows: string[][]; action: string }) {
  return (
    <section className="card p-3">
      <h2 className="font-bold">{title}</h2>
      <ul className="my-2 divide-y divide-slate-100">
        {rows.map(([name, sub, meta]) => (
          <li key={name} className="flex items-center justify-between gap-2 py-2"><Item name={name} sub={sub} /><Badge tone="blue">{meta}</Badge></li>
        ))}
      </ul>
      <button className="btn-outline w-full">{action}</button>
    </section>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader title="Karyawan" desc="Staff, peran, jadwal shift, dan PIN kasir.">
        <button className="btn-outline"><Icon name="calendar_month" />Jadwal Shift</button>
        <button className="btn-primary"><Icon name="person_add" />Tambah Karyawan</button>
      </PageHeader>
      <Stats items={[
        { label: 'Karyawan Aktif', value: '24', icon: 'group' },
        { label: 'Shift Hari Ini', value: '18', icon: 'badge' },
        { label: 'Ketepatan Hadir', value: '96,4%', icon: 'schedule' },
        { label: 'Keamanan PIN', value: '100%', icon: 'security' },
      ]} />
      <div className="grid items-start gap-3 xl:grid-cols-3">
        <section className="card min-w-0 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3">
            <h2 className="font-bold">Daftar Anggota Tim</h2>
            <Chips items={['Semua Peran', 'Kasir', 'Dapur', 'Manajer']} />
          </div>
          <Table head={['Karyawan', 'Peran', 'PIN', 'Shift', 'Aksi']}
            rows={STAFF.map(([name, id, role, shift]) => [
              <Item key="n" name={name} sub={id} />, <Badge key="r" tone="blue">{role}</Badge>, '••••', shift,
              <Actions key="a" icons={['more_vert']} />,
            ])} />
          <Pagination info="Menampilkan 4 dari 24 karyawan" pages={2} />
        </section>
        <div className="space-y-3">
          <List title="Shift Hari Ini" rows={SHIFTS} action="Atur Jadwal Mingguan" />
          <List title="Peran & Hak Akses" rows={ROLES} action="Kelola Hak Akses" />
        </div>
      </div>
    </>
  );
}
