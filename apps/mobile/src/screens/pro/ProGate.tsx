import type { ReactNode } from 'react';
import { ProPage } from '../../components/pro/ProParts';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateViews';
import { usePartnerVenue } from '../../hooks';
import type { Venue } from '../../services';

export type ProNavigation = {
  navigate: (screen: string, params?: unknown) => void;
  goBack?: () => void;
};

/**
 * Wraps every TÉCAP PRO screen. It only decides what to show: who may read or write what is
 * enforced by the database. Without a venue attached to the account there is nothing to manage.
 */
export function ProGate({
  navigation,
  title,
  subtitle,
  children,
}: {
  navigation: ProNavigation;
  title: string;
  subtitle?: string;
  children: (venue: Venue) => ReactNode;
}) {
  const venue = usePartnerVenue();
  const back = () => (navigation.goBack ? navigation.goBack() : navigation.navigate('MainTabs'));
  return (
    <ProPage title={title} subtitle={subtitle} onBack={back}>
      {venue.isLoading ? (
        <LoadingState label='Chargement de ton établissement…' />
      ) : venue.isError ? (
        <ErrorState
          error={venue.error}
          title='Espace PRO indisponible'
          onRetry={() => void venue.refetch()}
        />
      ) : !venue.data ? (
        <EmptyState
          icon='✦'
          title='Aucun établissement rattaché'
          body='TÉCAP PRO est réservé aux partenaires. Ton compte n’est rattaché à aucun établissement : contacte TÉCAP pour devenir partenaire.'
        />
      ) : (
        children(venue.data)
      )}
    </ProPage>
  );
}
