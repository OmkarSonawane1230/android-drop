import Skeleton from './Skeleton';
import styles from './SkeletonLoader.module.css';

export function HeaderSkeleton() {
  return (
    <div className={styles.headerSkeleton}>
      <div className={styles.headerContent}>
        <div className={styles.headerLeft}>
          <Skeleton width="150px" height="28px" />
        </div>
        <Skeleton width="48px" height="48px" borderRadius="50%" />
      </div>
    </div>
  );
}

export function DropZoneSkeleton() {
  return (
    <div className={styles.dropZoneSkeleton}>
      <Skeleton width="120px" height="120px" borderRadius="var(--radius-lg)" />
      <div className={styles.dropZoneText}>
        <Skeleton width="200px" height="28px" />
        <Skeleton width="250px" height="16px" />
      </div>
    </div>
  );
}

export function DeviceGridSkeleton() {
  return (
    <div className={styles.deviceGridSkeleton}>
      <div className={styles.deviceGridHeader}>
        <Skeleton width="180px" height="24px" />
        <Skeleton width="120px" height="32px" borderRadius="var(--radius-full)" />
      </div>
      <div className={styles.deviceGrid}>
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className={styles.deviceCard}>
            <Skeleton width="80px" height="80px" borderRadius="var(--radius-md)" />
            <Skeleton width="100px" height="16px" />
            <Skeleton width="60px" height="14px" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className={styles.pageSkeleton}>
      <HeaderSkeleton />
      <div className={styles.mainContent}>
        <DropZoneSkeleton />
        <DeviceGridSkeleton />
      </div>
      <div className={styles.statusBar}>
        <Skeleton width="150px" height="14px" />
        <Skeleton width="80px" height="24px" borderRadius="var(--radius-full)" />
      </div>
    </div>
  );
}
