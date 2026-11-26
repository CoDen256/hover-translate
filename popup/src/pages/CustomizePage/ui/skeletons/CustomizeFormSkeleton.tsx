import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";

// Loading chrome only: two slider groups with a preview well each, then the
// reset row. The page itself carries no MUI.
export const CustomizeFormSkeleton = () => {
  return (
    <Box sx={{ mt: 1.5 }}>
      <Stack spacing={1.75}>
        <Skeleton variant="rounded" width="100%" height={232} />
        <Skeleton variant="rounded" width="100%" height={232} />
        <Skeleton variant="rounded" width="100%" height={36.5} />
      </Stack>
    </Box>
  );
};
