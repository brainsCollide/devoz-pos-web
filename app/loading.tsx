import PageLoading from '../components/PageLoading';

export default function RootLoading() {
  return (
    <div className="mx-auto max-w-md p-6">
      <PageLoading label="Memuat…" />
    </div>
  );
}
