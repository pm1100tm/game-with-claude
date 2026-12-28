import { EmoticonSheet } from '@/widgets/emoticon-sheet';
import { ProjectInfo } from '@/widgets/project-info';
import { ProjectLayout } from '@/widgets/project-header';

export function BoardPage() {
  return (
    <ProjectLayout>
      {(project) => (
        <main className="flex flex-col items-start gap-5 p-5 lg:flex-row">
          <EmoticonSheet project={project} />
          <ProjectInfo key={project.id} project={project} />
        </main>
      )}
    </ProjectLayout>
  );
}
