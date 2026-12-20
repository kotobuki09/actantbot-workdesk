<p align="center">
  <a href="https://actantos.com/platform/workdesk">
    <img src="docs/images/actantbot-brand.png" alt="ActantBot" width="136">
  </a>
</p>

# ActantBot WorkDesk

<p align="center">
  Tài liệu self-hosting và triển khai cho portal ActantOS WorkDesk.
</p>

<p align="center">
  <a href="https://actantos.com">ActantOS</a> ·
  <a href="https://actantos.com/platform/workdesk">WorkDesk</a> ·
  <a href="https://eralab.si">ERA Lab</a> ·
  <a href="docs/hosting.md">Hosting</a> ·
  <a href="docs/operations.md">Operations</a>
</p>

## Tổng quan sản phẩm

<p align="center">
  <img src="docs/images/workdesk-overview.png" alt="Tổng quan sản phẩm ActantOS WorkDesk" width="860">
</p>

Ảnh tổng quan cho thấy portal WorkDesk hiện tại, bốn bề mặt ActantBot, và ranh giới triển khai self-hosted.

WorkDesk là portal self-hosted cho nhóm ActantBot. Portal có bốn bot chuyên biệt cho hướng dẫn IT, tiếp nhận sự cố bảo mật, yêu cầu quyền truy cập, và tri thức vận hành. ActantOS kernel kiểm tra các thao tác ghi theo policy, ký quyết định, và lưu receipt có thể audit.

Repo này là bộ tài liệu bàn giao cho operator. Repo chứa hướng dẫn deploy, mẫu cấu hình, kiến trúc, vận hành, xử lý lỗi, ảnh giao diện hiện tại, và các reference công khai cho privacy gateway và ví dụ industry playbook. Repo không chứa production source code WorkDesk, dữ liệu khách hàng, tài khoản lab, hoặc secret production.

## Bắt đầu

- [Hosting guide](docs/hosting.md) mô tả thứ tự triển khai.
- [Architecture](docs/architecture.md) mô tả ranh giới dịch vụ.
- [Operations guide](docs/operations.md) mô tả health check, backup, nâng cấp, và degraded mode.
- [Troubleshooting](docs/troubleshooting.md) ghép triệu chứng với cách kiểm tra.
- [Privacy gateway](docs/privacy-gateway.md) mô tả reference bảo vệ request gửi tới model và khôi phục response.
- [Industry playbooks](docs/industry-playbooks.md) giới thiệu các ví dụ thiết lập cho văn phòng, tài chính, y tế và sản xuất; đây chưa phải chính sách sẵn sàng triển khai.
- [Industry playbook reference](reference/industry-playbooks/README.md) cung cấp ví dụ có cấu trúc để liệt kê và truy xuất; đây không phải ứng dụng production hay gói runbook có thể cài đặt.
- [ActantOS WorkDesk](https://actantos.com/platform/workdesk) giới thiệu sản phẩm và giao diện portal hiện tại.

## Liên kết hệ sinh thái

- [ActantOS](https://actantos.com) là website sản phẩm.
- [WorkDesk](https://actantos.com/platform/workdesk) giới thiệu portal hỗ trợ IT cho nhân viên.
- [ERA Lab](https://eralab.si) cung cấp bối cảnh rộng hơn về lab và các dự án.

## Gia đình ActantBot

<table align="center">
  <tr>
    <td align="center"><img src="docs/images/bots/actantbot-it.png" alt="ActantBot IT" width="108"><br><strong>IT</strong><br><sub>Runbook</sub></td>
    <td align="center"><img src="docs/images/bots/actantbot-secure.png" alt="ActantBot Secure" width="108"><br><strong>Secure</strong><br><sub>Tiếp nhận sự cố</sub></td>
    <td align="center"><img src="docs/images/bots/actantbot-access.png" alt="ActantBot Access" width="108"><br><strong>Access</strong><br><sub>Yêu cầu truy cập</sub></td>
    <td align="center"><img src="docs/images/bots/actantbot-know.png" alt="ActantBot Know" width="108"><br><strong>Know</strong><br><sub>Tri thức vận hành</sub></td>
  </tr>
</table>

## Luồng chính

Người dùng đăng nhập qua OIDC. Portal gửi yêu cầu tới WorkDesk server. Server lưu trạng thái và gọi ActantOS kernel. Kernel đánh giá Cedar policy trước khi cho phép thao tác. Connector hoặc executor trả kết quả. Hệ thống đối soát kết quả và ghi receipt.

## Lưu ý an toàn

Không mở PostgreSQL hoặc kernel ra internet. Không dùng credential trong file mẫu cho môi trường thật. Không bật development login trong production. Không đưa password, OTP, raw provider token, dữ liệu khách hàng, hoặc secret vào issue public.

## Privacy gateway reference

`reference/privacy-gateway` là implementation mẫu công khai, có unit test, cho việc thay sensitive values bằng typed placeholders theo tenant/request/session trước khi gửi tới model và chỉ khôi phục placeholder chính xác trong response. Đây là integration contract có thể sao chép vào server, không phải production server source. Đọc [Privacy gateway](docs/privacy-gateway.md) trước khi bật external hoặc self-hosted model adapter.

Hướng dẫn tiếng Anh trong `README.md` và `docs/` là bản operator chính.

## Giấy phép

Repo này được phát hành theo [MIT License](LICENSE). Copyright (c) 2026 kotobuki09.
