import type { Metadata } from 'next';
import { ApiError, ownerApi } from '../../../lib/server-api';
import type { ReviewList } from '../../../lib/reviews';
import ReviewsView from './reviews-view';

export const metadata: Metadata = {
  title: 'Perlu Ditinjau · DevOz POS',
  description: 'Pembayaran dan order yang perlu diperiksa owner.',
};

export default async function Page() {
  let data: ReviewList | null = null;
  let error: string | null = null;
  try {
    data = await ownerApi<ReviewList>('reviews?limit=50');
  } catch (e) {
    // redirect (sesi dicabut) bukan ApiError, jadi tetap dilempar ke Next
    if (e instanceof ApiError) error = e.message;
    else throw e;
  }
  return <ReviewsView data={data} error={error} />;
}
