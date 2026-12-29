import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import type { SyncEvent } from "@maille/core/sync";

import { ClientError } from "graphql-request";
import { createClient, type Client } from "graphql-sse";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { Mutation } from "@/mutations";

import { graphql } from "@/gql";
import { graphqlClient } from "@/gql/client";
import { baseApiURL } from "@/lib/api";

import { useAccounts } from "./accounts";
import { useActivities } from "./activities";
import { useAssets } from "./assets";
import { useAuth } from "./auth";
import { useBudgets } from "./budgets";
import { useContacts } from "./contacts";
import { useCounterparties } from "./counterparties";
import { useCustomViews } from "./customViews";
import { useAssetDepreciations } from "./depreciations";
import { useFunds } from "./funds";
import { useInvestments } from "./investments";
import { useMovements } from "./movements";
import { useProjects } from "./projects";
import { storage } from "./storage";
import { useTemplates } from "./transactions/templates";

interface SyncState {
  lastEventTimestamp: number;
  mutationsQueue: Mutation[];
  mutationsInProcessing: boolean;
  syncClient: Client<true> | null;
  subscriptionConnected: boolean;
  mutate: (mutation: Mutation) => void;
  dequeueMutations: () => Promise<void>;
  fetchMissingEvents: () => Promise<void>;
  subscribe: () => Promise<void>;
  clear: () => void;
}

const missingEventsQuery = graphql(/* GraphQL */ `
  query MissingEvents($lastSync: Float!) {
    events(lastSync: $lastSync) {
      type
      payload
      createdAt
      clientId
    }
  }
`);

export const useSync = create<SyncState>()(
  persist(
    (set, get) => ({
      lastEventTimestamp: 0,
      mutationsQueue: [],
      mutationsInProcessing: false,
      syncClient: null,
      subscriptionConnected: false,

      mutate: (mutation) => {
        set({
          mutationsQueue: [...get().mutationsQueue, mutation],
        });

        mutation.events
          .map((event) => {
            return {
              ...event,
              user: useAuth.getState().user!.id,
              clientId: useAuth.getState().session!.id,
              createdAt: new Date(),
            };
          })
          .forEach((event) => {
            useActivities.getState().handleEvent(event);
            useMovements.getState().handleEvent(event);
            useAccounts.getState().handleEvent(event);
            useBudgets.getState().handleEvent(event);
            useProjects.getState().handleEvent(event);
            useFunds.getState().handleEvent(event);
            useAssets.getState().handleEvent(event);
            useAssetDepreciations.getState().handleEvent(event);
            useCounterparties.getState().handleEvent(event);
            useInvestments.getState().handleEvent(event);
            useContacts.getState().handleEvent(event);
            useCustomViews.getState().handleEvent(event);
            useTemplates.getState().handleEvent(event);
          });

        void get().dequeueMutations();
      },

      dequeueMutations: async () => {
        if (get().mutationsInProcessing) return;
        set({
          mutationsInProcessing: true,
        });

        const mutation = get().mutationsQueue.at(0);
        if (!mutation) {
          set({
            mutationsInProcessing: false,
          });
          return;
        }

        console.log("Dequeueing mutations", mutation);

        try {
          // The queue holds every mutation kind, so the document and its
          // variables travel together as one union — the request itself is
          // dispatched per-document at runtime.
          const result = await graphqlClient.request(
            mutation.mutation as unknown as TypedDocumentNode<
              unknown,
              Record<string, unknown>
            >,
            mutation.variables as Record<string, unknown>,
          );
          useActivities.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);
          useBudgets.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);
          useMovements.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);
          useProjects.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);
          useFunds.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);
          useAssets.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);
          useAssetDepreciations.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);
          useInvestments.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);
          useCounterparties.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);
          useContacts.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);
          useCustomViews.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);
          useTemplates.getState().handleMutationSuccess({
            ...mutation,
            result,
          } as Mutation);

          set({
            mutationsInProcessing: false,
            mutationsQueue: get().mutationsQueue.slice(1),
          });
          await get().dequeueMutations();
        } catch (e) {
          if (e instanceof TypeError) {
            set({
              mutationsInProcessing: false,
            });
            return;
          }

          if (e instanceof ClientError) {
            if (e.response.status === 500) {
              set({
                mutationsInProcessing: false,
              });
              return;
            }
          }

          set({
            mutationsInProcessing: false,
            mutationsQueue: get().mutationsQueue.slice(1),
          });
          console.error(e);
          useActivities.getState().handleMutationError(mutation);
          useBudgets.getState().handleMutationError(mutation);
          useMovements.getState().handleMutationError(mutation);
          useProjects.getState().handleMutationError(mutation);
          useFunds.getState().handleMutationError(mutation);
          useAccounts.getState().handleMutationError(mutation);
          useAssets.getState().handleMutationError(mutation);
          useAssetDepreciations.getState().handleMutationError(mutation);
          useCounterparties.getState().handleMutationError(mutation);
          useInvestments.getState().handleMutationError(mutation);
          useContacts.getState().handleMutationError(mutation);
          useCustomViews.getState().handleMutationError(mutation);
          useTemplates.getState().handleMutationError(mutation);
          await get().dequeueMutations();
        }
      },

      fetchMissingEvents: async () => {
        const missingEventsRequest = await graphqlClient.request(
          missingEventsQuery,
          {
            lastSync: get().lastEventTimestamp,
          },
        );
        set({
          lastEventTimestamp: Date.now(),
        });

        const clientId = useAuth.getState().session?.id;
        if (!clientId) {
          throw new Error("session not defined");
        }

        missingEventsRequest.events
          .map(
            (event) =>
              ({
                ...event,
                payload: JSON.parse(event.payload),
                createdAt: new Date(event.createdAt),
                user: useAuth.getState().user!.id,
              }) as SyncEvent,
          )
          .forEach((event) => {
            useActivities.getState().handleEvent(event);
            useMovements.getState().handleEvent(event);
            useBudgets.getState().handleEvent(event);
            useProjects.getState().handleEvent(event);
            useFunds.getState().handleEvent(event);
            useAccounts.getState().handleEvent(event);
            useAssets.getState().handleEvent(event);
            useAssetDepreciations.getState().handleEvent(event);
            useCounterparties.getState().handleEvent(event);
            useInvestments.getState().handleEvent(event);
            useContacts.getState().handleEvent(event);
            useCustomViews.getState().handleEvent(event);
            useTemplates.getState().handleEvent(event);
          });
      },

      subscribe: async () => {
        if (get().syncClient !== null) return;
        const client = createClient({
          url: `${baseApiURL}/graphql/stream`,
          singleConnection: true,
          credentials: "include",
          on: {
            connecting: (reconnecting) => {
              console.log("Connecting", reconnecting);
              set({ subscriptionConnected: false });
            },
            connected: () => {
              console.log("Connected");
              set({ subscriptionConnected: true });
            },
          },
          lazy: false,
          onNonLazyError: (error) => {
            console.error("Subscription error", error);
            set({ subscriptionConnected: false });
          },
        });
        set({ syncClient: client });

        try {
          await get().fetchMissingEvents();
        } catch (e) {
          console.error("Failed to fetch missing events", e);
          set({ syncClient: null, subscriptionConnected: false });
          return;
        }

        const subscription = client.iterate({
          query:
            "subscription { events { type, payload, createdAt, clientId } }",
        });

        const clientId = useAuth.getState().session!.id;
        console.log("Events subscription started");

        try {
          for await (const eventSerialized of subscription) {
            console.log("Received event", eventSerialized.data);
            const eventData = eventSerialized.data!.events as {
              type: SyncEvent["type"];
              payload: string;
              createdAt: number;
              clientId: string;
            };
            set({
              lastEventTimestamp: eventData.createdAt * 1000,
            });
            if (eventData.clientId === clientId) continue;

            const event = {
              type: eventData.type,
              payload: JSON.parse(eventData.payload),
              createdAt: new Date(eventData.createdAt * 1000),
              clientId: eventData.clientId,
            } as SyncEvent;

            useActivities.getState().handleEvent(event);
            useMovements.getState().handleEvent(event);
            useBudgets.getState().handleEvent(event);
            useProjects.getState().handleEvent(event);
            useFunds.getState().handleEvent(event);
            useAccounts.getState().handleEvent(event);
            useAssets.getState().handleEvent(event);
            useAssetDepreciations.getState().handleEvent(event);
            useCounterparties.getState().handleEvent(event);
            useInvestments.getState().handleEvent(event);
            useContacts.getState().handleEvent(event);
            useTemplates.getState().handleEvent(event);
          }
        } catch (e) {
          console.error("Subscription iteration error", e);
        }

        console.log("Finished subscription");
        set({ subscriptionConnected: false, syncClient: null });
      },

      clear: () => {
        set({
          lastEventTimestamp: 0,
          mutationsQueue: [],
          mutationsInProcessing: false,
          subscriptionConnected: false,
        });
      },
    }),
    {
      name: "sync",
      storage: storage,
      partialize: (state) =>
        Object.fromEntries(
          Object.entries(state).filter(
            ([key]) =>
              ![
                "mutationsInProcessing",
                "syncClient",
                "subscriptionConnected",
              ].includes(key),
          ),
        ),
    },
  ),
);
