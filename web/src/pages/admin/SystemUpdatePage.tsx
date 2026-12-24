import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Statistic, Tag } from 'antd';
import { CloudSyncOutlined, ReloadOutlined } from '@ant-design/icons';

import { adminApi, streamBuildLogs } from '../../lib/admin';
import { getErrorMessage } from '../../api/client';
import { useDocumentTitle } from '../../app/hooks';
import { formatDate } from '../../utils/firefly';

export default function SystemUpdatePage() {
  useDocumentTitle('站点构建');
  const queryClient = useQueryClient();
  const [lines, setLines] = useState<string[]>([]);
  const [streamError, setStreamError] = useState('');
  const [actionError, setActionError] = useState('');
  const consoleRef = useRef<HTMLPreElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const statusQuery = useQuery({
    queryKey: ['admin', 'site-status'],
    queryFn: adminApi.siteStatus,
    refetchInterval: (query) => (query.state.data?.building ? 3000 : false),
  });
  const status = statusQuery.data;

  const startBuild = useMutation({
    mutationFn: adminApi.startBuild,
    onError: (error) => setActionError(getErrorMessage(error, '启动构建失败，请稍后重试')),
    onSuccess: ({ buildId }) => {
      setActionError('');
      setStreamError('');
      setLines([]);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      streamBuildLogs(
        buildId,
        {
          onLine: (line) => setLines((previous) => [...previous.slice(-400), line]),
          onDone: () => {
            void queryClient.invalidateQueries({ queryKey: ['admin', 'site-status'] });
          },
        },
        controller.signal,
      ).catch((error) => {
        if (controller.signal.aborted) return;
        setStreamError(getErrorMessage(error, '构建日志连接中断'));
      });
    },
  });

  const running = Boolean(status?.building) || startBuild.isPending;

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    const node = consoleRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [lines]);

  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p>REBUILD THE SITE</p>
          <h1>站点构建</h1>
          <span>重新扫描 Markdown 内容、刷新搜索索引并同步站点状态。</span>
        </div>
        <Button
          type="primary"
          icon={startBuild.isPending ? <ReloadOutlined spin /> : <CloudSyncOutlined />}
          loading={startBuild.isPending}
          disabled={Boolean(status?.building) || startBuild.isPending}
          onClick={() => startBuild.mutate()}
        >
          {status?.building ? '构建进行中' : '开始构建'}
        </Button>
      </div>

      {actionError && <Alert type="error" showIcon message={actionError} style={{ marginBottom: 16 }} />}

      <div className="admin-grid">
        <Card className="admin-panel">
          <Statistic title="运行状态" value={status?.building ? '构建中' : '空闲'} />
        </Card>
        <Card className="admin-panel">
          <Statistic title="已发布文章" value={status?.postCount ?? 0} suffix="篇" />
        </Card>
        <Card className="admin-panel">
          <Statistic title="草稿" value={status?.draftCount ?? 0} suffix="篇" />
        </Card>
        <Card className="admin-panel">
          <Statistic
            title="上次构建"
            value={status?.lastBuildAt ? formatDate(status.lastBuildAt) : '尚未构建'}
          />
          {status?.lastBuildAt && (
            <Tag color={status.lastBuildSuccess ? 'green' : 'red'} style={{ marginTop: 8 }}>
              {status.lastBuildSuccess ? '成功' : '失败'}
            </Tag>
          )}
        </Card>
      </div>

      <Card
        className="admin-table-card"
        title="构建日志"
        extra={<span className="admin-muted">{running ? '实时输出中…' : '等待构建'}</span>}
      >
        {streamError && <Alert type="warning" showIcon message={streamError} style={{ marginBottom: 12 }} />}
        <pre ref={consoleRef} className="build-console">
          {lines.length > 0 ? lines.join('\n') : '点击右上角「开始构建」后，这里会实时显示扫描、渲染与索引日志。'}
        </pre>
      </Card>
    </div>
  );
}
