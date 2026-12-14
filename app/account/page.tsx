import { AccountForm } from '@/components/account-form';
import { StoreHeader } from '@/components/store-header';

export default function AccountPage() {
  return (
    <>
      <StoreHeader />
      <main className="account-page">
        <AccountForm />
      </main>
    </>
  );
}
