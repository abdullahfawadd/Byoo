import { Redirect } from 'expo-router';
import { useByoo } from '@/lib/state';
export default function Index() {
  const { local, user } = useByoo();
  return <Redirect href={local.finished && (!user || user.name) ? '/discover' : '/onboarding'}/>;
}

