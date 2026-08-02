import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Images, Save, Trash2, Upload } from 'lucide-react';
import { ApiResponseEnvelope } from '@fakebook/shared';
import { api } from '../lib/api';
import { Spinner } from '../components/common/Spinner';

interface QuickReplyPreset {
  command: string;
  name: string;
  description: string;
  imageUrls: string[];
}

const staticBase = String(api.defaults.baseURL || '/api').replace(/\/api\/?$/, '');

export const QuickReplyImagesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [files, setFiles] = useState<Record<string, File[]>>({});
  const [message, setMessage] = useState('');

  const presetsQuery = useQuery({
    queryKey: ['quick-reply-images'],
    queryFn: async () => {
      const response = await api.get('/pancake/quick-replies');
      return response.data as ApiResponseEnvelope<{ presets: QuickReplyPreset[] }>;
    },
  });

  const saveMutation = useMutation({
    mutationFn: async ({ command, images }: { command: string; images: File[] }) => {
      const form = new FormData();
      form.append('command', command);
      images.forEach((image) => form.append('images', image));
      await api.put('/pancake/quick-replies/images', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      return command;
    },
    onSuccess: (command) => {
      setFiles((current) => ({ ...current, [command]: [] }));
      setMessage(`Đã lưu ảnh cho ${command}`);
      queryClient.invalidateQueries({ queryKey: ['quick-reply-images'] });
    },
    onError: (error: any) => setMessage(error?.error?.message || 'Không lưu được ảnh.'),
  });

  const presets = presetsQuery.data?.success ? presetsQuery.data.data?.presets || [] : [];

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="max-w-6xl mx-auto space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-fb-text">Ảnh Quick Reply</h1>
          <p className="text-sm text-fb-text-muted mt-1">Chọn tối đa 30 ảnh gửi cùng mỗi câu trả lời mẫu trên Pancake.</p>
        </div>

        {message && <div className="bg-[#E7F3FF] text-fb-blue border border-blue-200 rounded-md px-4 py-3 text-sm">{message}</div>}
        {presetsQuery.isLoading && <div className="flex justify-center p-10"><Spinner /></div>}
        {presetsQuery.isError && <div className="text-red-600 bg-red-50 border border-red-200 rounded-md p-4">Không tải được danh sách quick reply.</div>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {presets.map((preset) => {
            const selected = files[preset.command] || [];
            const saving = saveMutation.isPending && saveMutation.variables?.command === preset.command;
            return (
              <section key={preset.command} className="bg-white border border-fb-border rounded-lg shadow-sm p-4 space-y-3">
                <div>
                  <div className="flex items-center gap-2">
                    <code className="bg-fb-bg text-fb-blue px-2 py-1 rounded font-bold">{preset.command}</code>
                    <h2 className="font-semibold">{preset.name}</h2>
                  </div>
                  <p className="text-sm text-fb-text-muted mt-2">{preset.description}</p>
                </div>

                {preset.imageUrls.length > 0 ? (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {preset.imageUrls.map((imageUrl) => (
                      <img key={imageUrl} src={`${staticBase}${imageUrl}`} alt={preset.name} className="w-20 h-20 object-cover rounded border border-fb-border shrink-0" />
                    ))}
                  </div>
                ) : (
                  <div className="h-20 bg-fb-bg rounded border border-dashed border-fb-border flex items-center justify-center text-sm text-fb-text-muted gap-2">
                    <Images size={18} /> Chưa có ảnh
                  </div>
                )}

                {selected.length > 0 && <p className="text-sm text-fb-text-muted">Đã chọn {selected.length} ảnh mới: {selected.map((file) => file.name).join(', ')}</p>}

                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-2 px-3 py-2 bg-fb-bg hover:bg-fb-hover rounded-md text-sm font-semibold cursor-pointer">
                    <Upload size={16} /> Chọn ảnh
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      className="hidden"
                      onChange={(event) => setFiles((current) => ({ ...current, [preset.command]: Array.from(event.target.files || []).slice(0, 30) }))}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={!selected.length || saving}
                    onClick={() => saveMutation.mutate({ command: preset.command, images: selected })}
                    className="inline-flex items-center gap-2 px-3 py-2 bg-fb-blue text-white rounded-md text-sm font-semibold disabled:opacity-50"
                  >
                    {saving ? <Spinner size={16} className="border-t-white" /> : <Save size={16} />} Lưu ảnh
                  </button>
                  {preset.imageUrls.length > 0 && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => saveMutation.mutate({ command: preset.command, images: [] })}
                      className="inline-flex items-center gap-2 px-3 py-2 text-red-600 hover:bg-red-50 rounded-md text-sm font-semibold"
                    >
                      <Trash2 size={16} /> Xóa tất cả
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default QuickReplyImagesPage;
