# Context Lab · Lỗi đăng nhập

Demo tương tác cho bài [Context Management](https://docs.google.com/document/d/1xndp2p75WZqrW5yYKPFSFUQgrhG_PiOs-qdQvvnOSNM/edit?tab=t.0#heading=h.f9xi7cehvka). Tình huống xuyên suốt là mã truy cập hết hạn khiến API trả 500. Một bản sửa chỉ đạt khi trả 401, giữ tên và kiểu của hai trường phản hồi, đồng thời cho phép mã hợp lệ đăng nhập.

## Chạy trên Windows

Dùng Python 3.12 và Node.js 22. Mở PowerShell ở thư mục gốc. Cài đặt lần đầu bằng các lệnh sau.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
npm.cmd run build
```

Khởi động mỗi lần bằng lệnh sau rồi mở [Context Lab](http://127.0.0.1:8000). Ctrl+C để dừng. Khi thay đổi giao diện cần chạy lại lệnh build.

```powershell
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Chế độ **Cục bộ** không cần API key. Không có request tới OpenAI khi mở trang. Nút **Đặt lại** bắt đầu từ đầu. Bản này thay demo phép cộng và chat cũ. Không đọc bộ nhớ SQLite từ bản trước.

## Kịch bản trình bày trong 5 phút

1. **Ngân sách** — Từ 128.000 trừ 8.000 cho đầu ra và 16.000 dự phòng, còn 104.000 token đầu vào. Kéo thanh để minh họa rồi nhấn Đặt lại. Chỉ ra dấu đỏ ở điều kiện HTTP 401 và hai dấu xanh còn lại.
2. **Chọn & ghép** — Tìm `login` và `checkExpiry`. Chọn `auth.py`, lần theo import đến `errors.py`, rồi thêm `checks.py`. Mở từng tệp và “Xem đầu vào đã ghép”. Dấu AST chỉ nhánh trả 500. Hệ thống lập chỉ mục 6 tệp mẫu và chỉ ghép mã được chọn. Xếp hạng dựa vào từ khóa, nhóm từ đồng nghĩa, định nghĩa hàm, phụ thuộc và trọng số cho mã lỗi cùng bài test. Nếu cần minh họa tìm theo nghĩa bằng vector thật, xem mục OpenAI.
3. **Nén lịch sử** — Nạp 4.000 dòng log, chọn “Toàn bộ lịch sử” để xem đầu vào vượt giới hạn. Chuyển qua Sliding Window, Observation Masking, tóm tắt JSON và kết hợp. Với cách kết hợp, bật “Thử bỏ sót…” và so sánh JSON nháp với Working Context sau xử lý. Điều kiện đăng nhập hợp lệ được khôi phục từ Control. Đọc lại 3 dòng cuối để chứng minh log gốc vẫn còn. Giảm còn 60 dòng để thử nén thủ công hoặc trước khi chạy Worker.
4. **Sửa & kiểm thử** — Lần lượt thử đổi tên trường, trả 401 cho mọi mã và chỉ sửa nhánh hết hạn. Kết quả mong đợi là 2/3, 2/3 và 3/3. Mở phản hồi JSON để giải thích trường hợp sai. Tắt quyền sửa rồi chạy lại. Backend từ chối thao tác ngay cả khi bản tóm tắt không nhắc tới quyền. Bật lại quyền trước khi tiếp tục.
5. **Đánh giá** — Quay về bước 3 và nạp 4.000 dòng. Bước 5 so sánh năm cách trên cùng mã và ngân sách. Chế độ cục bộ luôn thử cùng bản sửa đúng. Với cửa sổ mặc định, toàn bộ lịch sử vượt ngân sách và bốn phương án còn lại vừa. Kết quả chỉ phản ánh dữ liệu mẫu và phép ước tính.

## Hai cách tách context

- **Control–Working** luôn bật. Chỉ dẫn và ba điều kiện nằm trong Control. Working chứa mã đã chọn, lịch sử lệnh, log và bằng chứng kiểm thử ban đầu. Quyền sửa là công tắc mô phỏng của phiên, do backend kiểm tra riêng, không phải cơ chế phân quyền người dùng.
- **Main–Worker** thử riêng tại bước 4. Dùng 60 dòng log và so sánh hai lượt tắt/bật. Worker đọc log gốc trong cửa sổ riêng. Main nhận báo cáo thay cho lịch sử và mã thô. Nếu log không vừa cửa sổ Worker, giảm số dòng. Cục bộ trích xuất theo quy tắc. OpenAI dùng hai lượt gọi độc lập và cộng usage. Ghi lại số liệu trước khi đổi cấu hình.

## Tùy chọn OpenAI

Nếu chưa có `.env`, sao chép `.env.example` thành `.env`. Đặt `OPENAI_API_KEY` và `MODEL` hỗ trợ Chat Completions với JSON, khởi động lại rồi chọn OpenAI trên thanh đầu trang. Đừng commit khóa. Chỉ chạy trên localhost.

- Bước 2 có nút xếp hạng bằng `text-embedding-3-small`. Truy vấn và sáu tệp mẫu được gửi tới API. Điểm cosine bổ sung vào điểm tìm kiếm cục bộ. Token embedding được báo riêng.
- Bước 4 gửi context đã ghép cùng danh sách bản sửa. Model chọn một bản sửa cho trước. Backend kiểm thử hành vi bằng các hàm Python trên trạng thái giả lập, không thực thi mã model sinh ra, không dùng token xác thực thật và không ghi đè mã nguồn.
- Bước 5 chạy 1 hoặc 5 lượt mỗi phương án, tối đa 25 lượt gọi tính phí. Có thể dừng sau lượt đang chạy. Điền đơn giá đầu vào và đầu ra theo USD trên một triệu token để ước tính chi phí tổng chia số lần thành công. Bảng không tính ưu đãi cache. Mở từng dòng để xem sự khác biệt giữa các lần chạy. Lưu số liệu trước khi rời bước 5.

## Phạm vi đo

Cửa sổ, dự phòng và ngưỡng 80% là cấu hình minh họa. Dung lượng ước tính bằng byte UTF-8 của JSON chia ba và làm tròn lên. Lượt gọi thật còn có chỉ dẫn chọn bản sửa. Token API lấy từ usage. Thời gian đo phía server. Lịch sử đầu vào và log lặp được tạo cho bài mẫu. Tóm tắt theo quy tắc và thao tác đọc lại dùng dữ liệu trong RAM.

Bước 5 chủ động xử lý lịch sử để so sánh ngay cả khi chưa đạt ngưỡng. Mỗi lượt bắt đầu từ cùng lỗi. Điểm bỏ sót đếm số điều kiện không đạt khi kiểm thử. Demo chỉ bao gồm một nhiệm vụ trong kế hoạch nghiên cứu 10 nhiệm vụ × 5 cách × 5 lần. Không suy rộng kết quả thành benchmark 250 lượt hoặc số liệu của Claude Code và OpenCode.

## Kiểm thử

Sau khi build, chạy các lệnh sau. Bài kiểm tra Edge cần cổng 8765 trống. Không cần khóa API.

```powershell
.\.venv\Scripts\python.exe -m unittest -v
node smoke.cjs
```
