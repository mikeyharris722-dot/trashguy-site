import {notFound} from 'next/navigation';
import BonusBuyReview from '@/components/bonus-buy-review';
export default function BonusBuyReviewPage(){
 if(process.env.NODE_ENV==='production'||process.env.NEXT_PUBLIC_LOCAL_REVIEW!=='1')notFound();
 return <BonusBuyReview/>;
}
