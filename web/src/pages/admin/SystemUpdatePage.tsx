import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, App, Button, Card, Checkbox, List, Modal, Progress, Skeleton, Table, Tag, Tooltip,
} from 'antd';
import {
  CheckCircleOutlined, CloudDownloadOutlined, CloudSyncOutlined, CopyOutlined,
  GithubOutlined, ReloadOutlined, SyncOutlined, WarningOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';

import { adminApi } from '../../lib/admin';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import type { SyncTask, UpdateCommit, UpdateStatus } from '../../types';

const taskStorageKey = 'firefly.admin.activeSyncTask';

function formatTime(value?: string | null) {
  if (!value || value === 'unknown') return '未知';
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format('YYYY-MM-DD HH:mm') : value;
}

function short(value?: string, fallback = '—') {
  if (!value) return fallback;
  return value.length > 10 ? value.slice(0, 8) : value;
}

function phaseLabel(phase?: string) {
  const labels: Record<string, string> = {
    queued: '排队中', prepare: '准备环境', git: '同步代码', docker: '拉取镜像', build: '本地构建',
    restart: '重启容器', health: '健康检查', command: '执行同步脚本', done: '已完成', failed: '失败',
  };
  return (phase && labels[phase]) || phase || '—';
}

function phasePercent(phase?: string) {
  const values: Record<string, number> = {
    queued: 5, prepare: 12, git: 28, docker: 48, build: 58, restart: 76, health: 90, command: 55, done: 100, failed: 100,
  };
  return phase ? (values[phase] ?? 10) : 10;
}

function statusTag(status: string) {
  if (status === 'success') return <Tag color="green">成功</Tag>;
  if (status === 'failed') return <Tag color="red">失败</Tag>;
  if (status === 'queued') return <Tag color="blue">排队中</Tag>;
  return <Tag color="processing">执行中</Tag>;
}

export default function SystemUpdatePage() {
  useDocumentTitle('检查更新');
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [checkError, setCheckError] = useState('');
  const [syncConfirmOpen, setSyncConfirmOpen] = useState(false);
  const [confirmedRisk, setConfirmedRisk] = useState(false);
  const [taskId, setTaskId] = useState<string>(() => {
    try { return window.sessionStorage.getItem(taskStorageKey) || ''; } catch { return ''; }
  });
  const didAutoCheck = useRef(false);
  const notifiedTask = useRef('');
  const logRef = useRef<HTMLPreElement>(null);

  const overviewQuery = useQuery({
    queryKey: ['admin', 'updates'],
    queryFn: adminApi.updateOverview,
    refetchInterval: (query) => (query.state.data?.activeTask ? 4000 : false),
  });
  const overview = overviewQuery.data;

  const checkMutation = useMutation({
    mutationFn: (force: boolean) => adminApi.checkUpdate(force),
    onSuccess: (data) => {
      setStatus(data);
      setCheckError('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'updates'] });
    },
    onError: (error) => setCheckError(getErrorMessage(error, '检查上游更新失败')),
  });

  useEffect(() => {
    if (!didAutoCheck.current) {
      didAutoCheck.current = true;
      checkMutation.mutate(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!status && overview?.update) setStatus(overview.update);
  }, [overview?.update, status]);

  // 跟踪正在执行的任务；若上次离开页面时任务仍在运行，从总览恢复跟踪 ID。
  useEffect(() => {
    const activeId = overview?.activeTask?.id;
    if (activeId && activeId !== taskId) {
      setTaskId(activeId);
      try { window.sessionStorage.setItem(taskStorageKey, activeId); } catch { /* ignore */ }
    }
  }, [overview?.activeTask?.id, taskId]);

  const taskQuery = useQuery({
    queryKey: ['admin', 'sync-task', taskId],
    queryFn: () => adminApi.syncTask(taskId),
    enabled: Boolean(taskId),
    retry: false,
    refetchInterval: (query) => {
      const task = query.state.data;
      return task && (task.status === 'success' || task.status === 'failed') ? false : 1800;
    },
  });

  const startSync = useMutation({
    mutationFn: () => adminApi.startSync(status?.latest?.sha || undefined),
    onSuccess: (task) => {
      setSyncConfirmOpen(false);
      setConfirmedRisk(false);
      setTaskId(task.id);
      notifiedTask.current = '';
      try { window.sessionStorage.setItem(taskStorageKey, task.id); } catch { /* ignore */ }
      queryClient.invalidateQueries({ queryKey: ['admin', 'updates'] });
      message.success('上游同步任务已启动，正在跟踪执行日志');
    },
    onError: (error) => {
      message.error(getErrorMessage(error, '启动同步失败'));
      queryClient.invalidateQueries({ queryKey: ['admin', 'updates'] });
    },
  });

  const trackedTask: SyncTask | null = taskQuery.data || (taskId && overview?.activeTask?.id === taskId ? overview.activeTask : null);
  const latestTask = trackedTask || overview?.activeTask || overview?.lastTask || null;
  const running = Boolean(latestTask && latestTask.status !== 'success' && latestTask.status !== 'failed') || startSync.isPending;
  const syncCap = overview?.sync;

  useEffect(() => {
    if (taskQuery.data?.status === 'success' && notifiedTask.current !== taskQuery.data.id + ':success') {
      notifiedTask.current = taskQuery.data.id + ':success';
      message.success('上游同步已完成，请刷新页面加载新版前端资源');
      queryClient.invalidateQueries({ queryKey: ['admin', 'updates'] });
    } else if (taskQuery.data?.status === 'failed' && notifiedTask.current !== taskQuery.data.id + ':failed') {
      notifiedTask.current = taskQuery.data.id + ':failed';
      queryClient.invalidateQueries({ queryKey: ['admin', 'updates'] });
    }
  }, [taskQuery.data?.status, taskQuery.data?.id, message, queryClient]);

  useEffect(() => {
    const node = logRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [taskQuery.data?.logs?.length, latestTask?.id]);

  const bannerState = useMemo(() => {
    if (!status) return null;
    if (!status.comparable) {
      return {
        className: 'is-unknown',
        icon: <WarningOutlined />,
        title: '当前构建缺少可比较的提交信息',
        description: '开发环境或未注入 commit 的构建无法精确计算落后数量；下方仍展示上游分支最新提交，可直接同步分支最新版本。',
      };
    }
    if (status.update_available) {
      return {
        className: 'is-behind',
        icon: <CloudDownloadOutlined />,
        title: `发现 ${status.behind} 个新提交可同步`,
        description: '当前运行版本落后于上游分支。建议先查看下方提交说明与 GitHub 差异，再执行同步更新。',
      };
    }
    return {
      className: 'is-current',
      icon: <CheckCircleOutlined />,
      title: '当前已是最新版本',
      description: '运行提交与上游目标分支一致；如刚切换镜像源或需要重新部署，仍可手动执行同步。',
    };
  }, [status]);

  const selectHistoryTask = (id: string) => {
    setTaskId(id);
    try { window.sessionStorage.setItem(taskStorageKey, id); } catch { /* ignore */ }
    window.setTimeout(() => logRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
  };

  const copyManual = async () => {
    if (!syncCap?.manualCommand) return;
    try {
      await navigator.clipboard.writeText(syncCap.manualCommand);
      message.success('手动更新命令已复制');
    } catch {
      message.info('请手动选中命令复制');
    }
  };

  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p>UPSTREAM UPDATE</p>
          <h1>检查更新</h1>
          <span>对比当前部署与上游仓库分支，查看版本变更信息，并执行真实的上游同步更新。</span>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Button
            icon={<ReloadOutlined />}
            loading={checkMutation.isPending}
            onClick={() => checkMutation.mutate(true)}
          >
            检查上游更新
          </Button>
          <Button
            type="primary"
            icon={running ? <SyncOutlined spin /> : <CloudSyncOutlined />}
            disabled={!syncCap?.supported || running}
            onClick={() => { setConfirmedRisk(false); setSyncConfirmOpen(true); }}
          >
            {running ? '正在同步上游' : '执行同步更新'}
          </Button>
        </div>
      </div>

      {checkError && (
        <Alert
          type="error" showIcon message="检查上游更新失败" description={checkError}
          style={{ marginBottom: 16 }}
          action={<Button size="small" onClick={() => checkMutation.mutate(true)}>重试</Button>}
        />
      )}
      {overviewQuery.isError && (
        <Alert type="warning" showIcon message="同步能力状态加载失败" description={getErrorMessage(overviewQuery.error)} style={{ marginBottom: 16 }} />
      )}

      {overview && syncCap && !syncCap.supported && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="当前部署环境暂不支持在网页内一键同步"
          description={
            <div>
              <p style={{ margin: '4px 0 8px' }}>{syncCap.reason}</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <code style={{ padding: '6px 10px', background: 'rgba(0,0,0,0.06)', borderRadius: 6 }}>{syncCap.manualCommand}</code>
                <Button size="small" icon={<CopyOutlined />} onClick={copyManual}>复制命令</Button>
              </div>
            </div>
          }
        />
      )}

      {overview && syncCap && syncCap.supported && (
        <Alert
          type={syncCap.agentOnline || syncCap.mode === 'command' ? 'success' : 'info'}
          showIcon
          style={{ marginBottom: 16 }}
          message={syncCap.mode === 'compose-agent' ? '宿主机更新代理在线，支持一键同步' : '自定义同步命令已启用'}
          description={syncCap.reason}
        />
      )}

      {checkMutation.isPending && !status ? (
        <Card className="update-card"><Skeleton active paragraph={{ rows: 6 }} /></Card>
      ) : status && bannerState ? (
        <>
          <div className="update-grid update-grid-wide">
            <Card className="update-card" title="当前运行版本">
              <dl className="update-facts">
                <div><dt>版本</dt><dd>{status.current.version || 'dev'}</dd></div>
                <div>
                  <dt>提交</dt>
                  <dd>
                    <Tag>{status.current.short_commit || 'unknown'}</Tag>
                    {status.current.commit && status.current.commit !== 'unknown' && (
                      <a href={`https://github.com/${status.repository}/commit/${status.current.commit}`} target="_blank" rel="noreferrer">源码</a>
                    )}
                  </dd>
                </div>
                <div><dt>构建时间</dt><dd>{formatTime(status.current.build_time)}</dd></div>
              </dl>
            </Card>
            <Card className="update-card" title="上游目标">
              <dl className="update-facts">
                <div><dt>仓库</dt><dd><a href={`https://github.com/${status.repository}`} target="_blank" rel="noreferrer"><GithubOutlined /> {status.repository}</a></dd></div>
                <div><dt>分支</dt><dd><Tag color="blue">{status.branch}</Tag></dd></div>
                <div><dt>最近检查</dt><dd>{formatTime(status.checked_at)}{status.cached && <Tag>缓存</Tag>}</dd></div>
              </dl>
            </Card>
          </div>

          <Card className="update-card update-wide-card">
            <div className={`update-banner ${bannerState.className}`}>
              <span className="update-banner-icon">{bannerState.icon}</span>
              <div>
                <strong>{bannerState.title}</strong>
                <p>{bannerState.description}</p>
              </div>
              {status.compare_url && (
                <Button href={status.compare_url} target="_blank" rel="noreferrer">在 GitHub 查看差异</Button>
              )}
            </div>

            {status.latest && (
              <div className="update-latest">
                <div>
                  <span className="update-label">分支最新提交</span>
                  <strong>{status.latest.message || '(无提交说明)'}</strong>
                  <div className="update-meta">
                    <Tag>{status.latest.short_sha}</Tag>
                    <span>{status.latest.author || '未知作者'}</span>
                    <span>{formatTime(status.latest.date)}</span>
                  </div>
                </div>
                {status.latest.url && <a href={status.latest.url} target="_blank" rel="noreferrer">提交详情</a>}
              </div>
            )}
          </Card>

          <Card className="update-card update-wide-card" title={`待更新提交（${status.commits.length}）`}>
            {status.commits.length > 0 ? (
              <Table<UpdateCommit>
                rowKey="sha"
                size="small"
                dataSource={status.commits}
                pagination={status.commits.length > 10 ? { pageSize: 10 } : false}
                columns={[
                  { title: '提交', dataIndex: 'short_sha', width: 110, render: (value: string) => <Tag>{value}</Tag> },
                  { title: '提交说明', dataIndex: 'message' },
                  {
                    title: '作者 / 时间', width: 240,
                    render: (_, item) => `${item.author || '未知'} · ${formatTime(item.date)}`,
                  },
                  {
                    title: '链接', width: 80,
                    render: (_, item) => item.url ? <a href={item.url} target="_blank" rel="noreferrer">查看</a> : '—',
                  },
                ]}
              />
            ) : (
              <List
                size="small"
                locale={{ emptyText: status.comparable ? '没有待更新的提交，或提交已分叉（可通过差异链接查看详情）。' : '暂无可比较的提交列表，可参考上方分支最新提交。' }}
                dataSource={[]}
              />
            )}
          </Card>
        </>
      ) : (
        <Card className="update-card">
          <p style={{ margin: 0 }}>点击右上角「检查上游更新」获取最新版本信息。</p>
        </Card>
      )}

      {latestTask && (
        <Card
          className="update-card update-wide-card"
          title={<span>同步任务 {latestTask.id.slice(-10)} {statusTag(latestTask.status)}</span>}
          extra={<Tooltip title="任务状态保存在数据卷与 SQLite，API 容器重启期间会自动重连续接"><span className="admin-muted">自动刷新</span></Tooltip>}
        >
          {latestTask.status === 'success' && (
            <Alert
              type="success" showIcon style={{ marginBottom: 14 }}
              message={latestTask.message || '同步完成'}
              action={<Button type="primary" size="small" onClick={() => window.location.reload()}>刷新页面加载新版界面</Button>}
            />
          )}
          {latestTask.status === 'failed' && (
            <Alert type="error" showIcon style={{ marginBottom: 14 }} message="同步未成功" description={latestTask.message} />
          )}
          {running && taskQuery.isError && (
            <Alert type="info" showIcon style={{ marginBottom: 14 }} message="正在重新连接服务…" description="同步更新期间 API 容器可能重启，网络恢复后日志会自动续接。" />
          )}
          <div style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
              <span>当前阶段：{phaseLabel(latestTask.phase)} · {latestTask.message}</span>
              <span className="admin-muted">开始于 {formatTime(latestTask.startedAt)}</span>
            </div>
            <Progress
              percent={phasePercent(latestTask.phase)}
              status={latestTask.status === 'failed' ? 'exception' : latestTask.status === 'success' ? 'success' : 'active'}
            />
            <div className="admin-muted" style={{ fontSize: 12, marginTop: 6 }}>
              起始提交：{short(latestTask.fromCommit)} → 目标：{short(latestTask.targetCommit || status?.latest?.sha)} → 实际运行：{short(latestTask.toCommit)}
            </div>
          </div>
          <pre ref={logRef} className="build-console">
            {taskQuery.data?.logs?.length ? taskQuery.data.logs.join('\n') : (running ? '等待执行日志输出…' : '该历史任务无更多日志明细。')}
          </pre>
        </Card>
      )}

      {!!overview?.history.length && (
        <Card className="update-card update-wide-card" title="最近同步记录">
          <Table<SyncTask>
            rowKey="id" size="small" dataSource={overview.history} pagination={false}
            columns={[
              { title: '开始时间', dataIndex: 'startedAt', width: 165, render: (value: string) => formatTime(value) },
              { title: '状态', dataIndex: 'status', width: 100, render: (value: string) => statusTag(value) },
              { title: '阶段', dataIndex: 'phase', width: 110, render: (value: string) => phaseLabel(value) },
              { title: '结果说明', dataIndex: 'message', ellipsis: true },
              { title: '操作', key: 'action', width: 90, render: (_, item) => <Button type="link" size="small" onClick={() => selectHistoryTask(item.id)}>查看日志</Button> },
            ]}
          />
        </Card>
      )}

      <Modal
        title="确认同步上游更新？"
        open={syncConfirmOpen}
        onCancel={() => { if (!startSync.isPending) setSyncConfirmOpen(false); }}
        onOk={() => startSync.mutate()}
        okText="开始同步更新"
        cancelText="取消"
        okButtonProps={{ disabled: !confirmedRisk }}
        confirmLoading={startSync.isPending}
      >
        <Alert
          type="warning" showIcon style={{ marginBottom: 14 }}
          message="同步过程会更新容器并造成短暂访问中断"
          description={
            <ul style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.9 }}>
              <li>目标：{status?.repository || 'Bigzzh2022/GoPress'} 的 {status?.branch || 'main'} 分支最新版本。</li>
              <li>若存在 Git 仓库将仅做 <code>--ff-only</code> 快进合并；有未提交代码修改或分叉提交时自动中止，不会强制覆盖。</li>
              <li>文章 Markdown、SQLite 数据库、配置覆盖层与上传媒体均保存在独立数据卷中，不受代码同步影响。</li>
              <li>完成后浏览器仍需手动刷新一次，以加载新版前端静态资源。</li>
            </ul>
          }
        />
        <Checkbox checked={confirmedRisk} onChange={(event) => setConfirmedRisk(event.target.checked)}>
          我已了解上述影响，确认执行同步更新
        </Checkbox>
      </Modal>
    </div>
  );
}
