import { Component, OnInit } from '@angular/core';
import { HistorialPedidoServicio } from '../../../../Servicios/HistorialPedidoServicio';
import { Router } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AlertaServicio } from '../../../../Servicios/Alerta-Servicio';
import { LoginServicio } from '../../../../Servicios/LoginServicio';
import { SpinnerGlobalComponent } from '../../../../Componentes/spinner-global/spinner-global.component';
import { ViewChild, ElementRef } from '@angular/core';

@Component({
  selector: 'app-pedido-listado',
  imports: [CommonModule, FormsModule, SpinnerGlobalComponent],
  templateUrl: './pedido-listado.component.html',
  styleUrl: './pedido-listado.component.css'
})
export class PedidoListadoComponent implements OnInit {
  @ViewChild('dateInicio') dateInicio!: ElementRef;
  @ViewChild('dateFin') dateFin!: ElementRef;
  FechaInicioFormateada: string = '';
  FechaFinFormateada: string = '';
  VerOtros: boolean = false;
  Procesando = false;
  FechaInicio: string = '';
  FechaFin: string = '';
  PedidosOriginal: any[] = [];
  PedidosFiltrados: any[] = [];
  Busqueda: string = '';
  CampoOrden: string = '';
  Orden: 'asc' | 'desc' = 'asc';
  Cargando: boolean = false;
  Error: string = '';
  Rol: string | null = null;
  Roles: string | null = null;
  SuperAdmin: number | null = null;

  // Arrastre
  Arrastrando: boolean = false;
  InicioX: number = 0;
  UmbralEliminar: number = 80;
  PedidoArrastrado: any = null;
  ElementoFila: HTMLElement | null = null;



  constructor(private HistorialPedidoServicio: HistorialPedidoServicio,
    private Router: Router,
    private AlertaServicio: AlertaServicio,
    private LoginServicio: LoginServicio,
    private route: ActivatedRoute) { }

  ngOnInit(): void {

    this.Roles = this.LoginServicio.ObtenerRol();
    const payload = this.LoginServicio.ObtenerPayloadToken();
    this.Rol = payload?.NombreRol || null;
    this.SuperAdmin = payload?.SuperAdmin || null;

    this.VerOtros = this.route.snapshot.queryParamMap.get('verOtros') === 'true';

    // ================= FECHA ACTUAL =================
    const hoy = new Date();

    const anio = hoy.getFullYear();

    const mes = String(
      hoy.getMonth() + 1
    ).padStart(2, '0');

    const dia = String(
      hoy.getDate()
    ).padStart(2, '0');

    // ================= RANGO DEL MES =================
    const fechaHaceDosAnios = new Date();
    fechaHaceDosAnios.setFullYear(fechaHaceDosAnios.getFullYear() - 2);

    const primerDiaMes =
      fechaHaceDosAnios.toISOString().split('T')[0];
    // const primerDiaMes =
    //   `${anio}-${mes}-01`;

    const fechaActual =
      `${anio}-${mes}-${dia}`;

    // ================= FECHAS INICIALES =================
    this.FechaInicio = primerDiaMes;

    this.FechaFin = fechaActual;

    // ================= FECHAS FORMATEADAS =================
    this.FechaInicioFormateada =
      this.FormatearFecha(this.FechaInicio);

    this.FechaFinFormateada =
      this.FormatearFecha(this.FechaFin);


    this.CargarPedidos(this.VerOtros);
  }
  ObtenerClaseEstatus(nombre: string) {
    switch (nombre) {
      case 'CORTADO': return 'btn btn-cortado text-white';
      case 'CONFIRMADO': return 'btn btn-danger text-white';
      case 'CONFECCIONANDO': return 'btn btn-warning text-dark';
      case 'LISTO': return 'btn btn-success text-white';
      default: return 'btn btn-secondary';
    }
  }

  ObtenerIconoEstatus(nombre: string) {
    switch (nombre) {
      case 'CORTADO': return 'bi bi-scissors fw-bold';
      case 'CONFIRMADO': return 'bi bi-exclamation-circle fw-bold';
      case 'CONFECCIONANDO': return 'bi bi-gear';
      case 'LISTO': return 'bi bi-check-circle fw-bold';
      default: return 'bi bi-question-circle fw-bold';
    }
  }
  // ------------------- ARRASTRE -------------------
  IniciarArrastre(event: any, Pedido: any) {
    this.Arrastrando = true;
    this.PedidoArrastrado = Pedido;
    this.InicioX = event.touches?.[0].clientX || event.clientX;
    this.ElementoFila = (event.currentTarget as HTMLElement).querySelector('.fila-contenido');
    (event.currentTarget as HTMLElement).classList.add('activa');
  }

  DuranteArrastre(event: any) {
    if (!this.Arrastrando || !this.ElementoFila) return;

    const XActual = event.touches?.[0].clientX || event.clientX;
    let desplazamiento = XActual - this.InicioX;

    // Limitar a que no se mueva hacia la izquierda
    if (desplazamiento < 0) desplazamiento = 0;

    // Limitar al ancho del contenedor
    const anchoCart = this.ElementoFila.parentElement?.offsetWidth || 0;
    if (desplazamiento > anchoCart * 0.7) {
      desplazamiento = anchoCart * 0.7;
    }

    // Aplicar transform y sombra
    this.ElementoFila.style.transform = `translateX(${desplazamiento}px)`;
    this.ElementoFila.style.boxShadow = `rgba(0,0,0,0.2) ${desplazamiento / 10}px 4px 8px -2px`;
  }
  FinalizarArrastre() {
    if (!this.Arrastrando || !this.ElementoFila) return;

    const Desplazamiento = parseInt(this.ElementoFila.style.transform.replace('translateX(', '')) || 0;
    this.ElementoFila.parentElement?.classList.remove('activa');

    if (Desplazamiento > this.UmbralEliminar) {
      // Llama a la confirmación de eliminación
      this.EliminarPedidoConfirmacion(this.PedidoArrastrado);
    } else {
      this.ElementoFila.style.transform = 'translateX(0)';
      this.LimpiarArrastre();
    }

    this.Arrastrando = false;
  }

 EliminarPedidoConfirmacion(Pedido: any) {
  if (!Pedido) return;

  const montoFormateado = new Intl.NumberFormat('es-GT', { style: 'currency', currency: 'GTQ' }).format(Pedido.Total);

  this.AlertaServicio.PedirTexto(
    'Clave de Eliminación',
    `Cliente: ${Pedido.NombreCliente}\nMonto: ${montoFormateado}\n\nIngrese la clave para eliminar:`,
    'Clave...',
    'Eliminar',
    'Cancelar'
  ).then((claveIngresada: string | null) => {
    if (!claveIngresada) {
      if (this.ElementoFila) this.ElementoFila.style.transform = 'translateX(0)';
      this.LimpiarArrastre();
      return;
    }

    this.AlertaServicio.Confirmacion(
      '¿Eliminar este pedido?',
      `Cliente: ${Pedido.NombreCliente}\nMonto: ${montoFormateado}`,
      'Eliminar',
      'Cancelar'
    ).then((confirmado: boolean) => {
      if (confirmado) {
        this.Procesando = true;

        this.HistorialPedidoServicio.EliminarPedido(Pedido.CodigoPedido, claveIngresada).subscribe({
          next: () => {
            this.PedidosOriginal = this.PedidosOriginal.filter(p => p.CodigoPedido !== Pedido.CodigoPedido);
            this.FiltrarPedidos();
            this.AlertaServicio.MostrarExito('Pedido eliminado correctamente');
            if (this.ElementoFila) this.ElementoFila.style.transform = 'translateX(0)';
            this.LimpiarArrastre();
            this.Procesando = false;
          },
          error: (err) => {
            console.error('Error al eliminar:', err);

            const tipo = err?.error?.tipo;
            const mensaje =
              err?.error?.error?.message ||
              err?.error?.message ||
              'Ocurrió un error inesperado';

            if (tipo === 'Alerta') {
              this.AlertaServicio.MostrarAlerta(mensaje);
            }
            else if (tipo === 'Error') {
              this.AlertaServicio.MostrarError(err);
            }
            else {
              this.AlertaServicio.MostrarError(mensaje);
            }

            if (this.ElementoFila) this.ElementoFila.style.transform = 'translateX(0)';
            this.LimpiarArrastre();
            this.Procesando = false;
          }
        });
      } else if (this.ElementoFila) {
        this.ElementoFila.style.transform = 'translateX(0)';
        this.LimpiarArrastre();
      }
    });
  });
}

  LimpiarArrastre() {
    this.ElementoFila = null;
    this.PedidoArrastrado = null;
  }

// ------------------- CARGA Y FILTRO -------------------
CargarPedidos(verOtros: boolean = false) {
  this.Procesando = true;
  this.Cargando = true;
  this.Error = '';
  this.HistorialPedidoServicio.Listado(verOtros, this.FechaInicio, this.FechaFin).subscribe({
    next: (Respuesta: any) => {
      this.PedidosOriginal = Respuesta.data || [];
      this.FiltrarPedidos();
      this.Cargando = false;
      this.Procesando = false;
    },
    error: () => {
      this.Error = 'Error al cargar los pedidos.';
      this.Cargando = false;
      this.Procesando = false;
    }
  });
}

FiltrarPedidos() {
  this.PedidosFiltrados = this.PedidosOriginal
    .filter(p => {
      const termino = (this.Busqueda || '').toLowerCase().trim();

      const coincideBusqueda =
          p.NombreCliente?.toLowerCase().includes(termino) ||
          String(p.CodigoPedido).includes(termino);  
      const [fecha] = (p.FechaCreacion || '').split(' ');
      const [dia, mes, anio] = (fecha || '').split('/');
      const fechaPedido = new Date(
        Number(anio),
        Number(mes) - 1,
        Number(dia)
      );
      const fechaInicio = this.FechaInicio
        ? new Date(this.FechaInicio + 'T00:00:00')
        : null;
      const fechaFin = this.FechaFin
        ? new Date(this.FechaFin + 'T00:00:00')
        : null;
      const cumpleInicio = !fechaInicio || fechaPedido >= fechaInicio;
      const cumpleFin = !fechaFin || fechaPedido <= fechaFin;
      return coincideBusqueda && cumpleInicio && cumpleFin;
    })
    .sort((a, b) => {
      // Si NO hay orden seleccionado → respetar orden del backend
      if (!this.CampoOrden) {
        return 0;
      }

      let valorA = a[this.CampoOrden];
      let valorB = b[this.CampoOrden];

      if (this.CampoOrden === 'NombreCliente') {
        valorA = valorA?.toLowerCase() || '';
        valorB = valorB?.toLowerCase() || '';
      }

      if (this.CampoOrden === 'FechaEntrega') {
        const [diaA, mesA, anioA] = (valorA || '').split('/');
        const [diaB, mesB, anioB] = (valorB || '').split('/');
        valorA = new Date(
          Number(anioA),
          Number(mesA) - 1,
          Number(diaA)
        ).getTime();
        valorB = new Date(
          Number(anioB),
          Number(mesB) - 1,
          Number(diaB)
        ).getTime();
      }

      if (valorA > valorB) return this.Orden === 'asc' ? 1 : -1;
      if (valorA < valorB) return this.Orden === 'asc' ? -1 : 1;
      return 0;
    });
}


  AbrirDatePicker(tipo: 'inicio' | 'fin') {
    if (tipo === 'inicio') {
      this.dateInicio.nativeElement.showPicker();
    } else {
      this.dateFin.nativeElement.showPicker();
    }
  }

  // ================= FECHA INICIO =================
  OnFechaInicioChange() {

    this.FechaInicioFormateada =
      this.FormatearFecha(this.FechaInicio);

    // ================= RECARGAR =================
    this.CargarPedidos(
      this.VerOtros
    );
  }

  // ================= FECHA FIN =================
  OnFechaFinChange() {

    this.FechaFinFormateada =
      this.FormatearFecha(this.FechaFin);

    // ================= RECARGAR =================
    this.CargarPedidos(
      this.VerOtros
    );
  }
  FormatearFecha(fecha: string): string {
    if (!fecha) return '';

    const [anio, mes, dia] = fecha.split('-');
    return `${dia}/${mes}/${anio}`;
  }

  // ------------------- AUXILIARES -------------------
  OrdenarPor(campo: string) {

    if (this.CampoOrden === campo) {
      this.Orden = this.Orden === 'asc' ? 'desc' : 'asc';
    } else {
      this.CampoOrden = campo;
      this.Orden = 'asc';
    }

    this.FiltrarPedidos();
  }
  DescargarPDF(CodigoPedido: number) {
    this.Procesando = true;
    this.HistorialPedidoServicio.DescargarPDFPedido(CodigoPedido).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `pedido_${CodigoPedido}.pdf`;
        document.body.appendChild(a); // necesario en algunos navegadores
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url); // liberar memoria
        this.Procesando = false;
      },
      error: (err) => {
        console.error('Error al descargar PDF', err);
        this.Procesando = false;
      }
    });
  }
  ObtenerIconoOrden(campo: string) {

    if (this.CampoOrden !== campo) {
      return 'bi-arrow-down-up';
    }

    return this.Orden === 'asc'
      ? 'bi-sort-up'
      : 'bi-sort-down';
  }

  IrARuta(Ruta: string) { this.Router.navigate([Ruta]); }
  IrAGestion(codigo: number) {
    this.Router.navigate(
      ['/pedido-gestion', codigo],
      {
        queryParams: {
          verOtros: this.VerOtros
        }
      }
    );
  }
  IrAVentaImpresion(codigoPedido: number) {

    this.Router.navigate(['/venta-impresion', codigoPedido], {
      queryParams: {
        origen: 'pedido'
      }
    });

  }
  ObtenerRutaMenu(): string {
    if (this.VerOtros) {
      return '/menu-oficial';
    }
    if (this.Roles === 'EMPRESA_OFICIAL') {
      return '/menu';
    }
    if (this.Roles === 'EMPRESA_ASOCIADA') {
      return '/menu-asociada';
    }

    return '/login';
  }
  EsSuperAdmin(): boolean {
    return this.SuperAdmin === 1;
  }

  EsOficial(): boolean {
    return this.Rol === 'EMPRESA_OFICIAL';
  }

  EsAsociada(): boolean {
    return this.Rol === 'EMPRESA_ASOCIADA';
  }
}
