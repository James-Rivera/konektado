import { PolicyScreen } from '@/components/PolicyScreen';
import { privacyPolicy } from '@/constants/pilot-policies';

export default function PrivacyPolicyScreen() {
  return <PolicyScreen policy={privacyPolicy} relatedHref="/terms" relatedLabel="Terms of Service" />;
}
