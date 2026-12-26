import { StudioProvider } from "@/state/studio";
import { App } from "@/ui/app";

export default function Page() {
  return (
    <StudioProvider>
      <App />
    </StudioProvider>
  );
}
