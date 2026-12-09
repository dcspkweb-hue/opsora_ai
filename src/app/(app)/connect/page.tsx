import type { Metadata } from "next";
import { PageTitle } from "@/components/layout/PageTitle";
import { ConnectView } from "@/components/modules/connect/ConnectView";
import { channelsDemo, engagementDemo, postsDemo } from "@/modules/connect/demo";
import { modules } from "@/config/brand";

export const metadata: Metadata = { title: modules.connect.label };

export default function ConnectPage() {
  return (
    <>
      <PageTitle eyebrow={modules.connect.name} title={modules.connect.label} subtitle="One official, trackable channel instead of scattered WhatsApp groups." />
      <ConnectView posts={postsDemo} channels={channelsDemo} engagement={engagementDemo} />
    </>
  );
}
