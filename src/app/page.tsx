import { StudioProvider } from "@/state/studio";
import { WorkshopProvider } from "@/state/workshop";
import { App } from "@/ui/app";

export default function Page() {
  return (
    <StudioProvider>
      <WorkshopProvider>
        <App />
      </WorkshopProvider>
    </StudioProvider>
  );
}
