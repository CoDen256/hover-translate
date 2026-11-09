import { FC, ReactNode } from "react";
import { PageContainer } from "@toolpad/core/PageContainer";
import { NavTabs } from "@/widgets/NavTabs";
import { OutboxStatus } from "@/widgets/OutboxStatus";
import Stack from "@mui/material/Stack";

interface PageProps {
  children: ReactNode;
  title: string;
  additionalAction?: ReactNode;
}

export const Page: FC<PageProps> = ({ children, title, additionalAction }) => {
  return (
    <PageContainer title={title} slots={{
      toolbar: () => {
        return (
          <Stack direction="row" spacing={2} alignItems="center">
            {additionalAction ? additionalAction : null}
            <OutboxStatus />
          </Stack>
        );
      }
    }}
    >
      <NavTabs />
      {children}
    </PageContainer>
  );
};